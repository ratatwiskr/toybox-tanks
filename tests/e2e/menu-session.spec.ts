import { expect, test, type Page } from '@playwright/test';

async function snapshot(page: Page) {
  return page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Bridge missing');
    }
    return bridge.snapshot();
  });
}

test('browsing rooms from Pause preserves the active session', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Bridge missing');
    }
    bridge.loadScenario('active-shot');
    bridge.advanceTicks(1);
  });
  await page.keyboard.press('Escape');
  const paused = await snapshot(page);
  expect(paused.state).toBe('paused');
  expect(paused.ticks).toBeGreaterThan(0);
  expect(paused.shells).toHaveLength(1);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  expect(await snapshot(page)).toEqual(paused);
  await page.keyboard.press('ArrowDown');
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose room', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  expect(await snapshot(page)).toEqual({ ...paused, state: 'playing' });
});
