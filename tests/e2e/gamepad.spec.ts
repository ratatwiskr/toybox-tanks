import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import type { BridgeSnapshot } from './support/bridge';

interface SyntheticPadControl {
  axis(index: number, value: number): void;
  button(index: number, pressed: boolean, value?: number): void;
  connect(connected: boolean): void;
}

declare global {
  interface Window {
    __PAD_TEST__?: SyntheticPadControl;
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
    window.__PAD_TEST__ = {
      axis(index, value) {
        pad.axes[index] = value;
      },
      button(index, pressed, value = 0) {
        const button = pad.buttons[index];
        if (button !== undefined) {
          button.pressed = pressed;
          button.value = value;
        }
      },
      connect(connected) {
        pad.connected = connected;
      },
    };
  });
}

async function snapshot(page: Page): Promise<BridgeSnapshot> {
  return page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Test bridge missing');
    }
    return bridge.snapshot();
  });
}

// WebKit throttles requestAnimationFrame under Playwright, so a fixed timeout can
// elapse without a single poll. Wait for real frames when the adapter must observe
// a neutral sample or a Start release before the next input.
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

// Press, let the RAF loop observe the press and then the release, so menu
// repeat timing cannot add extra steps and the next tap starts from a fresh edge.
async function tapPadButton(page: Page, index: number): Promise<void> {
  await page.evaluate(
    (index) =>
      new Promise<void>((resolve) => {
        const pad = window.__PAD_TEST__;
        if (pad === undefined) {
          throw new Error('Synthetic pad missing');
        }
        pad.button(index, true, 1);
        requestAnimationFrame(() => {
          pad.button(index, false, 0);
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
    index,
  );
}

async function tapPadAxis(page: Page, index: number, value: number): Promise<void> {
  await page.evaluate(
    ({ index, value }) =>
      new Promise<void>((resolve) => {
        const pad = window.__PAD_TEST__;
        if (pad === undefined) {
          throw new Error('Synthetic pad missing');
        }
        pad.axis(index, value);
        requestAnimationFrame(() => {
          pad.axis(index, 0);
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
    { index, value },
  );
}

test.describe('synthetic gamepad adapter', () => {
  test('moves, aims, fires, pauses, and disconnects through a synthetic pad', async ({ page }) => {
    await installSyntheticPad(page);
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();

    // Let the real RAF loop take neutral samples before moving the stick;
    // otherwise the deliberate neutral gate correctly ignores a held input.
    await waitForFrames(page, 2);
    await expect(page.locator('#hudP1')).toHaveAttribute('data-device', /Pad 1/);

    const start = await snapshot(page);
    const initial = start.players[0];
    expect(initial).toBeDefined();
    if (initial === undefined) {
      return;
    }

    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.axis(0, 0.8);
    });

    await expect
      .poll(async () => (await snapshot(page)).players[0]?.x ?? Number.NaN, { timeout: 5_000 })
      .toBeGreaterThan(initial.x + 5);

    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.axis(0, 0);
      pad.axis(2, 1);
    });

    await expect
      .poll(async () => (await snapshot(page)).players[0]?.angle ?? Number.NaN, { timeout: 5_000 })
      .toBeCloseTo(0, 1);

    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.button(0, true, 1);
    });

    await expect
      .poll(async () => (await snapshot(page)).shells.length, { timeout: 5_000 })
      .toBeGreaterThan(0);

    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.axis(2, 0);
      pad.axis(3, 0);
      pad.button(0, false);
      pad.button(9, true, 1);
    });

    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.button(9, false);
    });
    // The adapter only resumes on a fresh Start edge, so a real frame must
    // observe the release before the button is pressed again.
    await waitForFrames(page, 2);
    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.button(9, true, 1);
    });

    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#hudP1')).toHaveAttribute('data-device', /Pad 1/);

    await page.evaluate(() => {
      const pad = window.__PAD_TEST__;
      if (pad === undefined) {
        throw new Error('Synthetic pad missing');
      }
      pad.connect(false);
    });
    await expect(page.locator('#hudP1')).toHaveAttribute('data-device', /keyboard/);
    await expect(page.locator('#hudP1')).not.toHaveAttribute('data-device', /Pad 1/);
  });

  test('navigates menus, confirms rooms, and backs out with a synthetic pad', async ({ page }) => {
    await installSyntheticPad(page);
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

    const solo = page.getByRole('button', { name: 'Solo', exact: true });
    const coop = page.getByRole('button', { name: 'Co-op 2 players', exact: true });
    const options = page.getByRole('button', { name: 'Options', exact: true });
    const sound = page.getByRole('button', { name: 'Sound on', exact: true });
    await expect(solo).toBeFocused();

    await tapPadButton(page, 13);
    await expect(coop).toBeFocused();

    await tapPadButton(page, 13);
    await expect(options).toBeFocused();

    // The stick uses the same menu path as the d-pad.
    await tapPadAxis(page, 1, 0.8);
    await expect(sound).toBeFocused();

    await tapPadAxis(page, 1, 0.8);
    await expect(solo).toBeFocused();

    await tapPadButton(page, 0);
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);

    await tapPadButton(page, 13);
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', '1');

    await tapPadButton(page, 0);
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('The Courtyard');

    await tapPadButton(page, 9);
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    await tapPadButton(page, 1);
    await expect(page.locator('#overlay')).toBeHidden();

    // Pause again, walk the list with the d-pad, and confirm Main menu.
    await tapPadButton(page, 9);
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    for (let step = 0; step < 5; step += 1) {
      await tapPadButton(page, 13);
    }
    await expect(page.getByRole('button', { name: 'Main menu', exact: true })).toBeFocused();
    await tapPadButton(page, 0);
    await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeFocused();
    await expect(page.locator('#dialog')).not.toHaveClass(/level-select/);
  });
});
