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
  await page.getByRole('button', { name: 'Room 02: The Courtyard' }).click();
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

test('restarting from Pause resets the room immediately', async ({ page }) => {
  const paused = await openPausedActiveShot(page);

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

test('browsing Tanks from the room picker changes the next loadout without touching the pause', async ({
  page,
}) => {
  const paused = await openPausedActiveShot(page);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose tanks', exact: true })).toBeVisible();
  expect(await snapshot(page)).toEqual(paused);

  await page.locator('[data-action="tank-pick"][data-player="1"][data-chassis="mortar"]').click();
  await expect(
    page.locator('[data-action="tank-pick"][data-player="1"][data-chassis="mortar"]'),
  ).toHaveAttribute('aria-checked', 'true');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Loadout: Striker · Mortar', exact: true }),
  ).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);

  await page.getByRole('button', { name: 'Restart with new tanks', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Restart room?', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Restart room', exact: true }).click();
  const launched = await snapshot(page);
  expect(launched.state).toBe('playing');
  expect(launched.players.map((player) => player.chassis)).toEqual(['striker', 'mortar']);
});

test('Tanks from a result screen returns to that result with focus restored', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Bridge missing');
    bridge.loadScenario('cleared');
  });
  const cleared = await snapshot(page);

  await page.getByRole('button', { name: 'Tanks', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose tanks', exact: true })).toBeVisible();
  expect(await snapshot(page)).toEqual(cleared);
  await page.locator('[data-action="tank-pick"][data-player="0"][data-chassis="mortar"]').click();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Room cleared!', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Tanks', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(cleared);
});

test('Pause has no Tanks entry', async ({ page }) => {
  await openPausedActiveShot(page);
  await expect(page.getByRole('button', { name: 'Tanks', exact: true })).toHaveCount(0);
});

test('Tanks screen supports keyboard selection and Escape', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/');
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }).click();

  const p1Striker = page.locator(
    '[data-action="tank-pick"][data-player="0"][data-chassis="striker"]',
  );
  const p1Mortar = page.locator(
    '[data-action="tank-pick"][data-player="0"][data-chassis="mortar"]',
  );
  const p1Bulwark = page.locator(
    '[data-action="tank-pick"][data-player="0"][data-chassis="bulwark"]',
  );
  const p1Decoy = page.locator('[data-action="tank-pick"][data-player="0"][data-chassis="decoy"]');
  const p2Mortar = page.locator(
    '[data-action="tank-pick"][data-player="1"][data-chassis="mortar"]',
  );
  await expect(p1Striker).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(p1Mortar).toHaveAttribute('aria-checked', 'true');
  await expect(p1Mortar).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(p1Bulwark).toHaveAttribute('aria-checked', 'true');
  await expect(p1Bulwark).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(p1Decoy).toHaveAttribute('aria-checked', 'true');
  await expect(p1Decoy).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(p1Bulwark).toHaveAttribute('aria-checked', 'true');
  await expect(p1Bulwark).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(p1Mortar).toHaveAttribute('aria-checked', 'true');
  await expect(p1Mortar).toBeFocused();
  await page.keyboard.press('ArrowDown');
  await expect(p2Mortar).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(
    page.getByRole('button', { name: 'Loadout: Mortar · Striker', exact: true }),
  ).toBeFocused();
});

test('Tanks screen keeps title, cards, and Done visible at compact sizes', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }).click();
  const title = page.getByRole('heading', { name: 'Choose tanks', exact: true });
  const done = page.getByRole('button', { name: 'Done', exact: true });
  const decoy = page.locator('[data-action="tank-pick"][data-player="1"][data-chassis="decoy"]');
  for (const size of [
    { width: 844, height: 390 },
    { width: 640, height: 360 },
    { width: 640, height: 300 },
  ]) {
    await page.setViewportSize(size);
    await expect(title).toBeInViewport({ ratio: 1 });
    await expect(done).toBeInViewport({ ratio: 1 });
    await expect(decoy).toBeInViewport({ ratio: 1 });
  }
});

test('Tanks screen Restart with new tanks confirms before restarting mid-room', async ({
  page,
}) => {
  const paused = await openPausedActiveShot(page);

  await page.getByRole('button', { name: 'Choose room', exact: true }).click();
  await page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }).click();
  await page.locator('[data-action="tank-pick"][data-player="1"][data-chassis="mortar"]').click();
  const restart = page.getByRole('button', { name: 'Restart with new tanks', exact: true });
  await expect(restart).toBeVisible();
  await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeVisible();
  await restart.click();
  await expect(
    page.getByRole('heading', { name: 'Restart with new tanks?', exact: true }),
  ).toBeVisible();
  await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);
  await page.getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose tanks', exact: true })).toBeVisible();
  await expect(restart).toBeFocused();
  expect(await snapshot(page)).toEqual(paused);
  await restart.click();
  await expect(
    page.getByRole('heading', { name: 'Restart with new tanks?', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: 'Restart room', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  const restarted = await snapshot(page);
  expect(restarted.state).toBe('playing');
  expect(restarted.room).toBe(paused.room);
  expect(restarted.ticks).toBe(0);
  expect(restarted.players.map((player) => player.chassis)).toEqual(['striker', 'mortar']);
});

test('?tanks= selects the loadout for a fresh room', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  await page.goto('/?tanks=mortar,striker');
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await expect(
    page.getByRole('button', { name: 'Loadout: Mortar · Striker', exact: true }),
  ).toBeVisible();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  const started = await snapshot(page);
  expect(started.state).toBe('playing');
  expect(started.players.map((player) => player.chassis)).toEqual(['mortar', 'striker']);
  await expect(page.locator('#chassis1')).toHaveText('MTR');
  await expect(page.locator('#chassis2')).toHaveText('STR');
  await expect(page.locator('#cooldown1')).toBeVisible();
  await expect(page.locator('#pips1')).toBeHidden();
});
