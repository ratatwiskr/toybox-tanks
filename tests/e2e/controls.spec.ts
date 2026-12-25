import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import type { BridgeSnapshot } from './support/bridge';

interface SyntheticPadControl {
  button(index: number, pressed: boolean, value?: number): void;
}

declare global {
  interface Window {
    __CONTROLS_PAD_TEST__?: SyntheticPadControl;
  }
}

async function installSyntheticPad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = {
      index: 0,
      id: 'Synthetic Pad',
      connected: true,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
    };
    Object.defineProperty(navigator, 'getGamepads', {
      configurable: true,
      value: () => [pad],
    });
    window.__CONTROLS_PAD_TEST__ = {
      button(index, pressed, value = 0) {
        const button = pad.buttons[index];
        if (button !== undefined) {
          button.pressed = pressed;
          button.value = value;
        }
      },
    };
  });
}

async function waitForFrames(page: Page, count: number): Promise<void> {
  await page.evaluate(
    (frames) =>
      new Promise<void>((resolve) => {
        let remaining = frames;
        const next = (): void => {
          remaining -= 1;
          if (remaining <= 0) {
            resolve();
            return;
          }
          requestAnimationFrame(next);
        };
        requestAnimationFrame(next);
      }),
    count,
  );
}

async function sample(page: Page, count = 1): Promise<BridgeSnapshot> {
  return page.evaluate((amount) => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Test bridge missing');
    }
    return bridge.advanceTicks(amount, { sampleInput: true });
  }, count);
}

async function startCoop(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await sample(page, 0);
}

async function openControls(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await page.getByTestId('controls-open').click();
  await expect(page.locator('#dialogTitle')).toContainText('Controls');
}

test('rebinds a keyboard key live, persists it, and cancels capture with Escape', async ({
  page,
}) => {
  await startCoop(page);
  await page.keyboard.press('Escape');
  await openControls(page);

  await page.getByTestId('binding-0-fire-0').click();
  await expect(page.getByTestId('controls-capture-note')).toContainText('press a key');
  await page.keyboard.press('Escape');
  await expect(page.getByTestId('binding-0-fire-0')).toContainText('F');

  await page.getByTestId('binding-0-fire-0').click();
  await page.keyboard.press('j');
  await expect(page.getByTestId('binding-0-fire-0')).toContainText('J');

  // Live apply: the resumed room fires from J, not the old F.
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  const before = await sample(page, 0);
  await page.keyboard.down('f');
  const withF = await sample(page, 2);
  await page.keyboard.up('f');
  expect(withF.shots).toBe(before.shots);
  await page.keyboard.down('j');
  const withJ = await sample(page, 2);
  await page.keyboard.up('j');
  expect(withJ.shots).toBe(before.shots + 1);

  // Persistence across reload.
  await page.reload();
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await openControls(page);
  await expect(page.getByTestId('binding-0-fire-0')).toContainText('J');
});

test('surfaces conflicts and resets controls to defaults', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await openControls(page);

  await page.getByTestId('binding-0-fire-0').click();
  await page.keyboard.press('w');
  await expect(page.getByTestId('controls-conflicts')).toContainText('shares');
  await expect(page.getByTestId('binding-0-fire-0')).toContainText('W');

  await page.getByTestId('controls-reset-p1').click();
  await expect(page.getByTestId('binding-0-fire-0')).toContainText('F');
  await expect(page.getByTestId('controls-conflicts')).toContainText('No binding conflicts');

  await page.getByTestId('controls-scheme').click();
  await expect(page.getByTestId('controls-scheme')).toContainText('Tank');
  await page.getByTestId('controls-reset-all').click();
  await expect(page.getByTestId('controls-scheme')).toContainText('Directional');
});

test('falls back to defaults when stored controls are corrupt', async ({ page }) => {
  await page.addInitScript(() => {
    localStorage.setItem('toybox-tanks.controls', '{broken');
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await openControls(page);
  await expect(page.getByTestId('binding-0-fire-0')).toContainText('F');
  await expect(page.getByTestId('controls-conflicts')).toContainText('No binding conflicts');
});

test('tank scheme drives along the hull and keeps the turret relative in play', async ({
  page,
}) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await openControls(page);
  await page.getByTestId('controls-scheme').click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();

  const start = await sample(page, 0);
  const initial = start.players[0];
  expect(initial).toBeDefined();
  if (initial === undefined) return;
  await page.keyboard.down('d');
  const turned = await sample(page, 12);
  await page.keyboard.up('d');
  expect(turned.players[0]?.hullAngle).toBeGreaterThan(initial.hullAngle);
  expect(turned.players[0]?.angle).toBeGreaterThan(initial.angle);
  await page.keyboard.down('w');
  const moved = await sample(page, 12);
  await page.keyboard.up('w');
  expect(moved.players[0]?.x).not.toBeCloseTo(turned.players[0]?.x ?? 0, 3);
});

test('captures a gamepad button and re-arms neutral after closing the controls screen', async ({
  page,
}) => {
  await installSyntheticPad(page);
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await openControls(page);
  await page.getByTestId('add-0-fire-gamepad').click();
  await expect(page.getByTestId('controls-capture-note')).toContainText('gamepad button');
  await waitForFrames(page, 2);
  await page.evaluate(() => {
    window.__CONTROLS_PAD_TEST__?.button(2, true, 1);
  });
  await expect(page.getByTestId('binding-0-fire-3')).toContainText('X');

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  // The button is still held after capture closed: the neutral guard must gate it.
  await sample(page, 0);
  await waitForFrames(page, 2);
  const held = await sample(page, 2);
  expect(held.shots).toBe(0);
  await page.evaluate(() => {
    window.__CONTROLS_PAD_TEST__?.button(2, false);
  });
  // One neutral tick re-arms the guard before the new fire button is pressed.
  await sample(page, 1);
  await page.evaluate(() => {
    window.__CONTROLS_PAD_TEST__?.button(2, true, 1);
  });
  const fired = await sample(page, 2);
  expect(fired.shots).toBeGreaterThan(0);
});
