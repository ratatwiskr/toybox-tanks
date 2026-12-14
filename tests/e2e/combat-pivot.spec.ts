import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });
  return errors;
}

test.describe('combat pivot playtest room', { tag: '@smoke' }, () => {
  test('opens the one-hit room, shows the magazine HUD, and restarts with R', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/?pivot=1');
    await expect(page).toHaveTitle(/Toybox Tanks/);
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('Pivot Room: Crossfire');
    await expect(page.locator('#roomInfo')).toContainText('Playtest · 125 px/s');
    await expect(page.locator('#hudP1 .pips s')).toHaveCount(2);
    await expect(page.locator('#hudP1 .pips s.spent')).toHaveCount(0);
    await expect(page.locator('#hudP2 .pips s')).toHaveCount(2);
    await expect(page.locator('#hp1')).toHaveText('♥');
    await expect(page.locator('#hp2')).toHaveText('♥');

    await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      bridge.advanceTicks(1, { commands: [{ x: 0, y: 0, turn: 0, fire: true }] });
    });

    await expect(page.locator('#hudP1 .pips s.spent')).toHaveCount(1);
    await expect(page.locator('#hudP1')).toHaveAttribute('data-aim', /shells 1\/2 · recharge/);

    await page.keyboard.press('KeyR');
    const restarted = await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      bridge.advanceTicks(0);
      return bridge.snapshot();
    });

    expect(restarted.state).toBe('playing');
    expect(restarted.shots).toBe(0);
    expect(restarted.shells).toHaveLength(0);
    expect(restarted.players.map((player) => player.ammo)).toEqual([2, 2]);
    await expect(page.locator('#hudP1 .pips s.spent')).toHaveCount(0);

    // Leaving the playtest rooms must restore the campaign HUD contract.
    await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      bridge.loadScenario('coop');
    });
    await expect(page.locator('#hudP1 .pips s')).toHaveCount(4);
    await expect(page.locator('#hp1')).toHaveText('♥ ♥ ♥');
    await expect(page.locator('#roomInfo')).toContainText('Room 1 /');

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('opens the same room with one actual player in solo mode', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/?pivot=1&mode=solo');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('Pivot Room: Crossfire');
    await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'solo');

    const solo = await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      return bridge.snapshot();
    });
    expect(solo.players).toHaveLength(1);
    expect(solo.players[0]?.ammo).toBe(2);
    expect(solo.enemies).toHaveLength(2);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('keeps the identical room while switching to the baseline-speed preset', async ({
    page,
  }) => {
    const errors = collectErrors(page);

    await page.goto('/?pivot=baseline-speed');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('Pivot Room: Crossfire');
    await expect(page.locator('#roomInfo')).toContainText('Playtest · 185 px/s');
    await expect(page.locator('#hudP1 .pips s')).toHaveCount(2);
    await expect(page.locator('#roomEnemies')).toHaveText('2 enemies left');

    expect(errors, errors.join('\n')).toEqual([]);
  });
});
