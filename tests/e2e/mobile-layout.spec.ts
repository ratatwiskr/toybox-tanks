import { expect, test, type Page } from '@playwright/test';

const viewports = [
  { width: 640, height: 300 },
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 900, height: 440 },
  { width: 932, height: 430 },
  { width: 1280, height: 800 },
];

interface TouchLayout {
  readonly app: { x: number; y: number; width: number; height: number };
  readonly arena: { x: number; y: number; width: number; height: number };
  readonly drive: { x: number; y: number; width: number; height: number };
  readonly aim: { x: number; y: number; width: number; height: number };
  readonly driveRest: { x: number; y: number; width: number; height: number };
  readonly aimRest: { x: number; y: number; width: number; height: number };
  readonly alt: { x: number; y: number; width: number; height: number };
  readonly gutterClass: boolean;
  readonly gutterValue: string;
}

async function startSolo(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#touchToggle')).toBeChecked();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
}

function readLayout(page: Page): Promise<TouchLayout> {
  return page.evaluate(() => {
    const box = (selector: string): DOMRect => {
      const element = document.querySelector(selector);
      if (element === null) throw new Error(selector);
      return element.getBoundingClientRect();
    };
    const appElement = document.querySelector('#app');
    if (!(appElement instanceof HTMLElement)) throw new Error('#app');
    const app = appElement.getBoundingClientRect();
    const layer = document.querySelector('#touchControls');
    if (!(layer instanceof HTMLElement)) throw new Error('#touchControls');
    return {
      app: { x: app.x, y: app.y, width: app.width, height: app.height },
      arena: box('#game'),
      drive: box('#driveZone'),
      aim: box('#aimZone'),
      driveRest: box('#driveRest'),
      aimRest: box('#aimRest'),
      alt: box('#altBtn'),
      gutterClass: layer.classList.contains('gutter'),
      gutterValue: appElement.style.getPropertyValue('--gut'),
    };
  });
}

for (const viewport of viewports) {
  test(`floating zones, resting sticks and gutters at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
    });
    await page.setViewportSize(viewport);
    await startSolo(page);
    await expect(page.locator('#driveZone')).toBeVisible();
    await expect(page.locator('#aimZone')).toBeVisible();
    await expect(page.locator('#driveRest')).toBeVisible();
    await expect(page.locator('#aimRest')).toBeVisible();
    await expect(page.locator('#altBtn')).toBeVisible();

    const free = Math.floor((viewport.width - ((viewport.height - 12) * 16) / 9) / 2) - 6;
    const candidate = Math.min(120, free);
    const expectedGutter = candidate >= 72 ? candidate : 0;
    const layout = await readLayout(page);
    expect(layout.gutterClass, 'gutter mode follows the free-space formula').toBe(
      expectedGutter > 0,
    );
    expect(Number.parseFloat(layout.gutterValue)).toBeCloseTo(expectedGutter, 1);
    expect(layout.arena.width / layout.arena.height).toBeCloseTo(16 / 9, 2);

    // Zones are full-height halves of the app, not fixed circles beside it.
    expect(layout.drive.x).toBeCloseTo(layout.app.x, 1);
    expect(layout.drive.y).toBeCloseTo(layout.app.y, 1);
    expect(layout.drive.height).toBeCloseTo(layout.app.height, 1);
    expect(layout.drive.width).toBeCloseTo(layout.app.width / 2, 1);
    expect(layout.aim.x).toBeCloseTo(layout.app.x + layout.app.width / 2, 1);
    expect(layout.aim.width).toBeCloseTo(layout.app.width / 2, 1);
    expect(layout.aim.height).toBeCloseTo(layout.app.height, 1);

    for (const box of [layout.arena, layout.driveRest, layout.aimRest, layout.alt]) {
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.y).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    }
    expect(layout.alt.width).toBeCloseTo(layout.alt.height, 2);
    expect(layout.alt.width).toBeGreaterThanOrEqual(44);
    expect(layout.driveRest.width).toBeCloseTo(layout.driveRest.height, 2);
    expect(layout.aimRest.width).toBeCloseTo(layout.aimRest.height, 2);
    expect(layout.aimRest.y - (layout.alt.y + layout.alt.height)).toBeGreaterThanOrEqual(12);

    if (expectedGutter > 0) {
      expect(layout.driveRest.x + layout.driveRest.width).toBeLessThanOrEqual(layout.arena.x + 1);
      expect(layout.aimRest.x).toBeGreaterThanOrEqual(layout.arena.x + layout.arena.width - 1);
      expect(layout.alt.x).toBeGreaterThanOrEqual(layout.arena.x + layout.arena.width - 1);
    } else {
      expect(layout.driveRest.x).toBeLessThan(layout.arena.x + layout.arena.width);
      expect(layout.aimRest.x + layout.aimRest.width).toBeGreaterThan(layout.arena.x);
    }

    // Turning touch off must not reclaim arena width in gutter mode or overlay mode.
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const holdFire = page.locator('#holdFireToggle');
    const holdDistance = page.locator('#holdFireDistance');
    await expect(holdFire).toBeChecked();
    await expect(holdDistance).toBeEnabled();
    await holdFire.uncheck();
    await expect(holdDistance).toBeDisabled();
    await holdFire.check();
    await expect(holdDistance).toBeEnabled();
    // Adjust value via DOM (range keyboard increments can be browser/platform-specific).
    await holdDistance.evaluate((el) => {
      const input = el as HTMLInputElement;
      input.value = '0.55';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      input.dispatchEvent(new Event('change', { bubbles: true }));
    });
    await expect(holdDistance).toHaveValue('0.55');
    await page.locator('#touchToggle').uncheck();
    const panel = page.locator('.options-panel');
    await expect(panel).toBeVisible();
    const panelBox = await panel.boundingBox();
    if (panelBox === null) throw new Error('Options panel missing');
    expect(panelBox.x).toBeGreaterThanOrEqual(0);
    expect(panelBox.y).toBeGreaterThanOrEqual(0);
    expect(panelBox.x + panelBox.width).toBeLessThanOrEqual(viewport.width);
    expect(panelBox.y + panelBox.height).toBeLessThanOrEqual(viewport.height);
    const music = page.getByRole('slider', { name: 'Music volume', exact: true });
    await music.focus();
    await music.press('Home');
    await music.press('ArrowRight');
    await expect(music).toHaveValue('0.05');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    const withoutTouch = await page.locator('#game').boundingBox();
    if (withoutTouch === null) throw new Error('Arena missing after disabling touch');
    expect(withoutTouch.width).toBeCloseTo(layout.arena.width, 1);
    expect(withoutTouch.height).toBeCloseTo(layout.arena.height, 1);
    await expect(page.locator('#touchControls')).toBeHidden();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    await expect(page.locator('#overlay')).toBeHidden();
  });
}

for (const viewport of [
  { width: 390, height: 844 },
  { width: 720, height: 1280 },
]) {
  test(`portrait stays playable with controls below the arena at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
    });
    await page.setViewportSize(viewport);
    await startSolo(page);
    const hint = page.locator('#rotateHint');
    await expect(hint).toBeVisible();
    await expect(hint).toContainText('Best in landscape');
    await expect(page.locator('#driveZone')).toBeVisible();
    await expect(page.locator('#aimZone')).toBeVisible();
    await expect(page.locator('#driveRest')).toBeVisible();
    await expect(page.locator('#aimRest')).toBeVisible();
    await expect(page.locator('#altBtn')).toBeVisible();

    const layout = await readLayout(page);
    expect(layout.arena.width / layout.arena.height).toBeCloseTo(16 / 9, 2);
    for (const box of [layout.driveRest, layout.aimRest, layout.alt]) {
      expect(box.y).toBeGreaterThanOrEqual(layout.arena.y + layout.arena.height - 1);
    }
    const hintBox = await hint.boundingBox();
    if (hintBox === null) throw new Error('Portrait hint missing');
    expect(hintBox.y).toBeGreaterThanOrEqual(layout.arena.y + layout.arena.height);
    expect(hintBox.height).toBeLessThan(80);
    expect(await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot().state)).toBe('playing');
    expect((await page.evaluate(() => window.__TOYBOX_TEST__?.advanceTicks(1)))?.state).toBe(
      'playing',
    );

    await page.locator('#rotateDismiss').click();
    await expect(hint).toBeHidden();
    expect((await page.evaluate(() => window.__TOYBOX_TEST__?.advanceTicks(1)))?.state).toBe(
      'playing',
    );
  });
}

test('HUD menu tap is not intercepted by the floating zones', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await startSolo(page);
  const menu = await page.locator('#pauseBtn').boundingBox();
  if (menu === null) throw new Error('Missing menu button');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  try {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: menu.x + menu.width / 2, y: menu.y + menu.height / 2, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
  } finally {
    await session.detach();
  }
});
