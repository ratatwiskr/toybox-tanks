import { expect, type Page } from '@playwright/test';

import type { CaptureScene } from './catalogue-support';

export async function configureMobileCapture(page: Page, scene: CaptureScene): Promise<void> {
  if (scene.mobile !== undefined) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
    });
  }
  await page.setViewportSize(
    scene.mobile === 'portrait' ? { width: 640, height: 300 } : scene.viewport,
  );
}

export async function verifyMobileCapture(page: Page, scene: CaptureScene): Promise<unknown> {
  if (scene.mobile === undefined) return null;
  await expect(page.locator('#app')).toHaveClass(/touch-enabled/);
  await expect(page.locator('#app')).toHaveClass(/compact/);
  const initial = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
  if (initial === undefined) throw new Error('Mobile scene bridge missing');
  expect(initial.mode).toBe('solo');
  expect(initial.state).toBe('playing');
  expect(initial.ticks).toBe(0);
  const hidesAlt = initial.players.some(
    (player) => player.chassis === 'mortar' || player.chassis === 'bulwark',
  );

  if (scene.mobile === 'portrait') {
    await page.setViewportSize(scene.viewport);
    await expect(page.locator('#rotateHint')).toBeVisible();
    await expect(page.locator('#rotateHint')).toContainText('Best in landscape');
    await expect(page.locator('#touchControls')).toBeVisible();
    await expect(page.locator('#overlay')).toBeHidden();
    await expect
      .poll(async () => page.evaluate(() => window.__TOYBOX_TEST__?.snapshot().state))
      .toBe('playing');
    const playing = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
    if (playing === undefined) throw new Error('Playing mobile bridge missing');
    expect(playing.time).toBe(initial.time);
    expect(playing.players).toEqual(initial.players);
    await page.evaluate(async () => {
      await new Promise<void>((resolve) => {
        requestAnimationFrame(() =>
          requestAnimationFrame(() => {
            resolve();
          }),
        );
      });
      window.__TOYBOX_TEST__?.render();
    });
    return {
      mobile: scene.mobile,
      landscapeHint: await page.locator('#rotateHint').boundingBox(),
      arena: await page.locator('#game').boundingBox(),
    };
  }

  await expect(page.locator('#driveZone')).toBeVisible();
  await expect(page.locator('#aimZone')).toBeVisible();
  await expect(page.locator('#driveRest')).toBeVisible();
  await expect(page.locator('#aimRest')).toBeVisible();
  if (hidesAlt) {
    await expect(page.locator('#altBtn')).toBeHidden();
  } else {
    await expect(page.locator('#altBtn')).toBeVisible();
  }
  await expect(page.locator('#overlay')).toBeHidden();

  const free = Math.floor((scene.viewport.width - ((scene.viewport.height - 12) * 16) / 9) / 2) - 6;
  const candidate = Math.min(120, free);
  const expectedGutter = candidate >= 72 ? candidate : 0;
  const gutterClass = await page
    .locator('#touchControls')
    .evaluate((element) => element.classList.contains('gutter'));
  expect(gutterClass).toBe(expectedGutter > 0);

  const box = async (selector: string) => {
    const bounds = await page.locator(selector).boundingBox();
    if (bounds === null) throw new Error(`Mobile layout bounds missing: ${selector}`);
    return bounds;
  };
  const app = await box('#app');
  const arena = await box('#game');
  const drive = await box('#driveZone');
  const aim = await box('#aimZone');
  const driveRest = await box('#driveRest');
  const aimRest = await box('#aimRest');
  const alt = hidesAlt ? null : await box('#altBtn');
  const layout = [app, arena, drive, aim, driveRest, aimRest, ...(alt === null ? [] : [alt])];

  expect(arena.width / arena.height).toBeCloseTo(16 / 9, 2);
  expect(drive.x).toBeCloseTo(app.x, 1);
  expect(drive.y).toBeCloseTo(app.y, 1);
  expect(drive.width).toBeCloseTo(app.width / 2, 1);
  expect(drive.height).toBeCloseTo(app.height, 1);
  expect(aim.x).toBeCloseTo(app.x + app.width / 2, 1);
  expect(aim.width).toBeCloseTo(app.width / 2, 1);
  expect(aim.height).toBeCloseTo(app.height, 1);
  if (alt !== null) {
    expect(alt.width).toBeCloseTo(alt.height, 2);
    expect(alt.width).toBeGreaterThanOrEqual(44);
    expect(aimRest.y - (alt.y + alt.height)).toBeGreaterThanOrEqual(12);
  }
  expect(driveRest.width).toBeCloseTo(driveRest.height, 2);
  expect(aimRest.width).toBeCloseTo(aimRest.height, 2);

  for (const bounds of layout) {
    expect(bounds.x).toBeGreaterThanOrEqual(-1);
    expect(bounds.y).toBeGreaterThanOrEqual(-1);
    expect(bounds.x + bounds.width).toBeLessThanOrEqual(scene.viewport.width + 1);
    expect(bounds.y + bounds.height).toBeLessThanOrEqual(scene.viewport.height + 1);
  }
  if (expectedGutter > 0) {
    expect(driveRest.x + driveRest.width).toBeLessThanOrEqual(arena.x + 1);
    expect(aimRest.x).toBeGreaterThanOrEqual(arena.x + arena.width - 1);
    if (alt !== null) {
      expect(alt.x).toBeGreaterThanOrEqual(arena.x + arena.width - 1);
    }
  } else {
    expect(driveRest.x).toBeLessThan(arena.x + arena.width);
    expect(aimRest.x + aimRest.width).toBeGreaterThan(arena.x);
  }
  return {
    mobile: scene.mobile,
    gutter: expectedGutter,
    arena,
    drive,
    aim,
    driveRest,
    aimRest,
    alt,
  };
}
