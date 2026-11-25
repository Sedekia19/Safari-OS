import { test, expect, type APIRequestContext, type Page } from '@playwright/test';
import { unusedDateRequest } from './fixtures';

// Dedicated local demonstration instance only. These tests never use real telecom or money.
const prompt = 'I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.';
interface Booking { id: string; reference: string; journey_id: string; activity_id: string; provider_id: string; status: string }
interface Recovery { id: string; journey_id: string; status: string; options: { provider_id: string }[] }
interface Snapshot { bookings: Booking[]; recoveries: Recovery[]; providers: { id: string; category: string }[]; events: { id: string; kind: string; journey_id?: string }[] }

async function login(request: APIRequestContext, role: 'ops' | 'traveler' | 'provider', provider_id?: string) {
  const response = await request.post('/api/auth/demo', { data: { role, ...(provider_id ? { provider_id } : {}) } });
  expect(response.ok(), await response.text()).toBeTruthy();
  const data = await response.json();
  return { Authorization: `Bearer ${data.token}` };
}
async function snapshot(request: APIRequestContext, headers: Record<string, string>): Promise<Snapshot> {
  const response = await request.get('/api/state', { headers });
  expect(response.ok(), await response.text()).toBeTruthy();
  return response.json();
}
async function uiSMS(page: Page, provider: string, text: string) {
  await page.getByTestId('provider-select').selectOption(provider);
  await page.getByTestId('demo-sms-input').fill(text);
  const sent = page.waitForResponse(r => r.url().includes('/api/demo/sms') && r.request().method() === 'POST');
  await page.getByTestId('demo-sms-send').click();
  const response = await sent;
  expect(response.ok(), await response.text()).toBeTruthy();
  await expect(page.getByTestId('demo-sms-input')).toHaveValue('');
}

// Intentionally serial: this exercises shared persisted provider capacity and one UI session.
test.describe.configure({ mode: 'serial' });
test.beforeEach(async ({ request }) => {
  const health = await request.get('/api/health');
  expect(health.ok()).toBeTruthy();
  const status = await health.json();
  expect(status.demo_mode, 'E2E requires a dedicated demo instance').toBe(true);
  expect(status.sms_mode, 'E2E must never send network SMS').toBe('local');
});
test('traveler, basic-phone provider, and command complete self-healing journey', async ({ page, request }) => {
  const ops = await login(request, 'ops');
  await page.goto('/demo');
  await page.getByTestId('request-input').fill(await unusedDateRequest(request, ops, prompt));
  const creation = page.waitForResponse(r => new URL(r.url()).pathname === '/api/journeys' && r.request().method() === 'POST');
  await page.getByTestId('create-journey').click();
  const created = await creation;
  expect(created.ok(), await created.text()).toBeTruthy();
  const { journey } = await created.json();
  expect(journey.id).toBeTruthy();
  const bookingRequest = page.waitForResponse(r => r.url().includes(`/api/journeys/${journey.id}/book`) && r.request().method() === 'POST');
  await page.getByTestId('book-journey').click();
  expect((await bookingRequest).ok()).toBeTruthy();
  let state = await snapshot(request, ops);
  const originalBookings = state.bookings.filter(b => b.journey_id === journey.id);
  expect(originalBookings.length).toBeGreaterThanOrEqual(3);
  expect(originalBookings.every(b => b.status === 'PENDING_PROVIDER')).toBeTruthy();
  const culture = originalBookings.find(b => state.providers.find(p => p.id === b.provider_id)?.category === 'culture')!;
  expect(culture).toBeTruthy();
  await uiSMS(page, culture.provider_id, `NDIYO ${culture.reference}`);
  await expect.poll(async () => (await snapshot(request, ops)).bookings.find(b => b.id === culture.id)?.status).toBe('CONFIRMED');
  await uiSMS(page, culture.provider_id, `FUTA ${culture.reference}`);
  state = await snapshot(request, ops);
  const recovery = state.recoveries.find(r => r.journey_id === journey.id)!;
  expect(recovery).toBeTruthy();
  expect(recovery.options.length).toBeGreaterThan(0);
  expect(state.bookings.find(b => b.id === culture.id)?.status).toBe('CANCELED');
  const approval = page.waitForResponse(r => r.url().includes(`/api/recovery/${recovery.id}/approve`) && r.request().method() === 'POST');
  await page.getByTestId('approve-recovery').click();
  expect((await approval).ok()).toBeTruthy();
  state = await snapshot(request, ops);
  const replacement = state.bookings.find(b => b.journey_id === journey.id && !originalBookings.some(old => old.id === b.id))!;
  expect(replacement).toBeTruthy();
  expect(replacement.status).toBe('PENDING_PROVIDER');
  expect(state.recoveries.find(r => r.id === recovery.id)?.status).not.toBe('RECOVERED');
  await uiSMS(page, replacement.provider_id, `YES ${replacement.reference}`);
  await expect.poll(async () => (await snapshot(request, ops)).recoveries.find(r => r.id === recovery.id)?.status).toBe('RECOVERED');
  state = await snapshot(request, ops);
  expect(state.bookings.find(b => b.id === replacement.id)?.status).toBe('CONFIRMED');
  expect(state.bookings.find(b => b.id === culture.id)?.status).toBe('CANCELED');
  expect(state.events.filter(e => e.journey_id === journey.id).length).toBeGreaterThan(6);
});

test('duplicate ingress, wrong provider, and rejected approval create no extra commitments', async ({ request }) => {
  const traveler = await login(request, 'traveler');
  const ops = await login(request, 'ops');
  const creation = await request.post('/api/journeys', { headers: traveler, data: { request: await unusedDateRequest(request, ops, prompt), idempotency_key: crypto.randomUUID() } });
  expect(creation.ok(), await creation.text()).toBeTruthy();
  const { journey } = await creation.json();
  const book = await request.post(`/api/journeys/${journey.id}/book`, { headers: traveler, data: { authorized: true } });
  expect(book.ok(), await book.text()).toBeTruthy();
  let state = await snapshot(request, ops);
  const original = state.bookings.filter(b => b.journey_id === journey.id);
  const booking = original.find(b => state.providers.find(p => p.id === b.provider_id)?.category === 'culture')!;
  const wrongProvider = state.providers.find(p => p.id !== booking.provider_id)!;
  const wrong = await login(request, 'provider', wrongProvider.id);
  const denied = await request.post(`/api/bookings/${booking.id}/respond`, { headers: wrong, data: { action: 'accept' } });
  expect([403,404]).toContain(denied.status());
  const event_id = crypto.randomUUID();
  const body = { provider_id: booking.provider_id, text: `YES ${booking.reference}`, event_id };
  const accepted = await request.post('/api/demo/sms', { headers: ops, data: body });
  expect(accepted.ok(), await accepted.text()).toBeTruthy();
  const eventsAfterAccept = (await snapshot(request, ops)).events.filter(e => e.journey_id === journey.id && e.kind === 'booking').length;
  const repeated = await request.post('/api/demo/sms', { headers: ops, data: body });
  expect(repeated.ok(), await repeated.text()).toBeTruthy();
  state = await snapshot(request, ops);
  expect(state.events.filter(e => e.journey_id === journey.id && e.kind === 'booking').length).toBe(eventsAfterAccept);
  const cancelBody = { provider_id: booking.provider_id, text: `CANCEL ${booking.reference}`, event_id: crypto.randomUUID() };
  expect((await request.post('/api/demo/sms', { headers: ops, data: cancelBody })).ok()).toBeTruthy();
  expect((await request.post('/api/demo/sms', { headers: ops, data: cancelBody })).ok()).toBeTruthy();
  state = await snapshot(request, ops);
  const recoveries = state.recoveries.filter(r => r.journey_id === journey.id);
  expect(recoveries).toHaveLength(1);
  const rejected = await request.post(`/api/recovery/${recoveries[0].id}/approve`, { headers: traveler, data: { approved: false } });
  expect(rejected.ok(), await rejected.text()).toBeTruthy();
  state = await snapshot(request, ops);
  expect(state.bookings.filter(b => b.journey_id === journey.id)).toHaveLength(original.length);
  expect(state.recoveries.find(r => r.id === recoveries[0].id)?.status).not.toBe('RECOVERED');
});
