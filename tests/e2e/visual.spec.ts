import { test, expect, type Page } from '@playwright/test';
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';

const artifacts = resolve(import.meta.dirname, '../../artifacts');
async function ready(page: Page, route: string) {
  const synchronized = page.waitForResponse(response => new URL(response.url()).pathname === '/api/state' && response.status() === 200);
  await page.goto(route, { waitUntil: 'domcontentloaded' });
  await synchronized;
  await expect(page.locator('.loading-overlay')).toHaveCount(0);
  await expect(page.locator('main')).toBeVisible();
}
async function noHorizontalOverflow(page: Page, route: string) {
  const excess = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(excess, `Horizontal overflow at ${route}`).toBeLessThanOrEqual(1);
}

test('desktop surfaces synchronize without browser exceptions or horizontal overflow', async ({ page }) => {
  await mkdir(artifacts, { recursive: true });
  await page.setViewportSize({ width: 1440, height: 1000 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await ready(page, '/');
  await expect(page.getByTestId('request-input')).toBeVisible();
  await noHorizontalOverflow(page, '/');
  await page.screenshot({ path: resolve(artifacts, 'home-desktop.png'), fullPage: true });
  for (const route of ['/concierge', '/journey', '/bookings', '/impact', '/safety', '/partner', '/command', '/recovery', '/settings']) {
    await ready(page, route);
    await noHorizontalOverflow(page, route);
  }
  await page.setViewportSize({ width: 1600, height: 1100 });
  await ready(page, '/demo');
  await expect(page.getByTestId('provider-select')).toBeVisible();
  await noHorizontalOverflow(page, '/demo');
  await page.screenshot({ path: resolve(artifacts, 'demo-desktop.png'), fullPage: true });
  expect(errors).toEqual([]);
});

test('mobile traveler and journey views remain usable at 390 pixels', async ({ page }) => {
  await mkdir(artifacts, { recursive: true });
  await page.setViewportSize({ width: 390, height: 844 });
  const errors: string[] = [];
  page.on('pageerror', error => errors.push(error.message));
  await ready(page, '/');
  await expect(page.getByTestId('request-input')).toBeVisible();
  await noHorizontalOverflow(page, '/');
  await page.screenshot({ path: resolve(artifacts, 'home-mobile.png'), fullPage: true });
  await ready(page, '/journey');
  await noHorizontalOverflow(page, '/journey');
  await page.screenshot({ path: resolve(artifacts, 'journey-mobile.png'), fullPage: true });
  expect(errors).toEqual([]);
});
