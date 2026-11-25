import { test, expect } from '@playwright/test';
import { unusedDateRequest } from './fixtures';

type Booking = { id: string; reference: string; journey_id: string; activity_id: string; provider_id: string; status: string };
type Recovery = { id: string; journey_id: string; status: string };
type Journey = { id: string; activities: { id: string; category: string }[]; budget: { remaining_minor: number; paid_minor: number } };
type Snapshot = { bookings: Booking[]; recoveries: Recovery[]; journeys: Journey[]; integrations: Record<string, unknown> };

test('a traveler approves a recovery and a different provider confirms it', async ({ page, request }) => {
  const login = await request.post('/api/auth/demo', { data: { role: 'ops' } });
  expect(login.ok()).toBeTruthy();
  const identity = await login.json();
  const token = identity.token ?? identity.access_token;
  const state = async (): Promise<Snapshot> => {
    const response = await request.get('/api/state', { headers: { Authorization: `Bearer ${token}` } });
    expect(response.ok()).toBeTruthy();
    return response.json();
  };
  const before = await state();
  const integration = before.integrations.africastalking ?? before.integrations.sms;
  const mode = before.integrations.at_mode ?? before.integrations.sms_mode ??
    (typeof integration === 'object' && integration ? (integration as Record<string, unknown>).mode : integration);
  expect(mode, 'This test may create only local simulated communication events').toBe('local');

  page.on('dialog', dialog => dialog.accept());
  await page.goto('/demo');
  await page.getByTestId('request-input').fill(await unusedDateRequest(request, { Authorization: `Bearer ${token}` }, 'I have $100 and six hours in Zanzibar. I want a cultural experience, authentic local food, and a sunset activity.'));
  const createdResponse = page.waitForResponse(response => response.url().endsWith('/api/journeys') && response.request().method() === 'POST');
  await page.getByTestId('create-journey').click();
  const created = await (await createdResponse).json();
  const journeyId: string = (created.journey ?? created).id;
  expect(journeyId).toBeTruthy();
  await page.getByTestId('book-journey').click();
  await expect.poll(async () => (await state()).bookings.filter(b => b.journey_id === journeyId && b.status === 'PENDING_PROVIDER').length).toBeGreaterThan(0);
  const initial = await state();
  const bookings = initial.bookings.filter(b => b.journey_id === journeyId);

  const send = async (providerId: string, command: string) => {
    await page.getByTestId('provider-select').selectOption(providerId);
    await page.getByTestId('demo-sms-input').fill(command);
    const response = page.waitForResponse(r => r.url().endsWith('/api/demo/sms') && r.request().method() === 'POST');
    await page.getByTestId('demo-sms-send').click();
    expect((await response).ok()).toBeTruthy();
    await expect(page.getByTestId('demo-sms-input')).toHaveValue('');
  };
  for (const booking of bookings) await send(booking.provider_id, `YES ${booking.reference}`);
  await expect.poll(async () => (await state()).bookings.filter(b => b.journey_id === journeyId && b.status === 'CONFIRMED').length).toBe(bookings.length);

  const journey = initial.journeys.find(j => j.id === journeyId)!;
  const activity = journey.activities.find(a => a.category === 'culture') ?? journey.activities[0];
  const original = bookings.find(b => b.activity_id === activity.id)!;
  await send(original.provider_id, `CANCEL ${original.reference}`);
  await expect.poll(async () => (await state()).recoveries.find(r => r.journey_id === journeyId)?.status).toBe('AWAITING_TRAVELER_APPROVAL');
  await page.getByTestId('approve-recovery').first().click();
  await expect.poll(async () => (await state()).bookings.filter(b => b.journey_id === journeyId && b.status === 'PENDING_PROVIDER').length).toBe(1);
  const replacement = (await state()).bookings.find(b => b.journey_id === journeyId && b.status === 'PENDING_PROVIDER')!;
  expect(replacement.provider_id).not.toBe(original.provider_id);
  await send(replacement.provider_id, `NDIYO ${replacement.reference}`);
  await expect.poll(async () => (await state()).recoveries.find(r => r.journey_id === journeyId)?.status).toBe('RECOVERED');
  const finalJourney = (await state()).journeys.find(j => j.id === journeyId)!;
  expect(finalJourney.budget.remaining_minor).toBeGreaterThanOrEqual(0);
  expect(finalJourney.budget.paid_minor).toBe(0);
});

test('traveler layout fits a phone viewport', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.getByTestId('request-input')).toBeVisible();
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth);
  expect(overflow).toBe(false);
});
