import { test, expect } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import { unusedDateRequest } from './fixtures';

test.use({ baseURL: process.env.PREVIEW_BASE_URL ?? 'http://127.0.0.1:4173' });
test('production PWA opens its saved journey after a hard offline navigation', async ({ page, request, context }) => {
  test.setTimeout(90_000);
  const health = await request.get('/api/health');
  expect(health.ok()).toBeTruthy();
  const status = await health.json();
  expect(status.demo_mode).toBe(true);
  expect(status.sms_mode).toBe('local');
  const login = await request.post('/api/auth/demo', { data: { role: 'traveler' } });
  expect(login.ok()).toBeTruthy();
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}` };
  const description = await unusedDateRequest(request, headers, 'I have $100 and six hours in Zanzibar. I want culture, local food, and sunset.');
  const creation = await request.post('/api/journeys', { headers, data: { request: description, idempotency_key: crypto.randomUUID() } });
  expect(creation.ok(), await creation.text()).toBeTruthy();
  const { journey } = await creation.json();
  const synchronized = page.waitForResponse(response => new URL(response.url()).pathname === '/api/state' && response.status() === 200);
  await page.goto('/journey');
  await synchronized;
  await expect(page.getByTestId('journey-timeline')).toBeVisible();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller));
  await expect.poll(() => page.evaluate(() => {
    const item = localStorage.getItem('safari-itinerary-v1');
    return item ? JSON.parse(item).state.journeys[0]?.id : null;
  })).toBe(journey.id);
  const cachedAssets = await page.evaluate(async () => {
    const keys = (await caches.keys()).filter(key => key.startsWith('safari-shell-'));
    const cache = await caches.open(keys[0]);
    return (await cache.keys()).map(item => new URL(item.url).pathname);
  });
  expect(cachedAssets.some(path => path.endsWith('.js'))).toBe(true);
  expect(cachedAssets.some(path => path.endsWith('.css'))).toBe(true);
  let mutations = 0;
  page.on('request', request => { if (!['GET','HEAD'].includes(request.method())) mutations++; });
  try {
    await context.setOffline(true);
    await page.goto('/journey', { waitUntil: 'domcontentloaded' });
    await expect(page.locator('.connection-banner')).toContainText(/offline/i);
    await expect(page.locator('.connection-banner')).toContainText('Last sync');
    await expect(page.getByTestId('journey-timeline')).toBeVisible();
    await expect(page.getByTestId('journey-timeline')).toContainText(journey.activities[0].title);
    await expect(page.getByTestId('book-journey')).toBeDisabled();
    expect(mutations).toBe(0);
    const artifacts = resolve(import.meta.dirname, '../../artifacts');
    await mkdir(artifacts, { recursive: true });
    await page.screenshot({ path: resolve(artifacts, 'journey-offline.png'), fullPage: true });
  } finally {
    await context.setOffline(false);
  }
  await expect(page.locator('.connection-banner')).toHaveCount(0);
});
