import { expect, test, type Page } from '@playwright/test';

import type { BridgeSnapshot } from './support/bridge';

async function snapshot(page: Page): Promise<BridgeSnapshot> {
  return page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Bridge missing');
    }
    return bridge.snapshot();
  });
}

async function openPausedActiveShot(page: Page): Promise<BridgeSnapshot> {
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
  return paused;
}

test('browsing rooms from Pause preserves the active session', async ({ page }) => {
  const paused = await openPausedActiveShot(page);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  expect(await snapshot(page)).toEqual(paused);
  await page.keyboard.press('ArrowDown');
  expect(await snapshot(page)).toEqual(paused);

  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose room', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose room', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  expect(await snapshot(page)).toEqual({ ...paused, state: 'playing' });
});

test('switching rooms from Pause confirms and Cancel keeps the run', async ({ page }) => {
  const paused = await openPausedActiveShot(page);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  await page.getByRole('button', { name: 'Stage 02: The Courtyard' }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();

  await expect(page.getByRole('heading', { name: 'Switch rooms?', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  await expect(page.getByRole('button', { name: /Roll out!/ })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: /Roll out!/ }).click();
  await page.getByRole('button', { name: 'Switch room', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();

  const switched = await snapshot(page);
  expect(switched.state).toBe('playing');
  expect(switched.room).toBe(1);
  expect(switched.ticks).toBe(0);
  expect(switched.shells).toHaveLength(0);
});

test('restarting from Pause confirms and Cancel keeps the run', async ({ page }) => {
  const paused = await openPausedActiveShot(page);

  await page.getByRole('button', { name: 'Restart room', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Restart room?', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Restart room', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Restart room', exact: true }).click();
  await page.getByRole('button', { name: 'Restart room', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();

  const restarted = await snapshot(page);
  expect(restarted.state).toBe('playing');
  expect(restarted.room).toBe(paused.room);
  expect(restarted.ticks).toBe(0);
  expect(restarted.shells).toHaveLength(0);
});

test('ending the run from Pause confirms and Cancel restores focus', async ({ page }) => {
  const paused = await openPausedActiveShot(page);

  await page.getByRole('button', { name: 'Main menu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Leave the table?', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Main menu', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Main menu', exact: true }).click();
  await page.getByRole('button', { name: 'Main menu', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Toybox Tanks', exact: true })).toBeVisible();
  const menu = await snapshot(page);
  expect(menu.state).toBe('menu');
  expect(menu.room).toBe(0);
  expect(menu.ticks).toBe(0);
});

test('Back from the room picker returns to the originating result screen', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Bridge missing');
    }
    bridge.loadScenario('cleared');
  });
  const cleared = await snapshot(page);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  expect(await snapshot(page)).toEqual(cleared);
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Room cleared!', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Choose room', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(cleared);
});
