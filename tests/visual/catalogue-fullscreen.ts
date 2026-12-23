import { expect, type Page } from '@playwright/test';

import type { CaptureScene } from './catalogue-support';

export class FullscreenUnsupportedError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FullscreenUnsupportedError';
  }
}

export async function configureFullscreenCapture(page: Page, scene: CaptureScene): Promise<void> {
  if (scene.fullscreen === true && scene.mobile === undefined) {
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
    });
  }
}

async function ready(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() =>
        requestAnimationFrame(() => {
          resolve();
        }),
      );
    });
    window.__TOYBOX_TEST__?.render();
  });
}

export async function enterFullscreenCapture(page: Page, scene: CaptureScene): Promise<unknown> {
  if (scene.fullscreen !== true) return null;
  const button = page.locator('#fullscreenBtn');
  const enabled = await page.evaluate(() => document.fullscreenEnabled);
  if (!enabled || !(await button.isEnabled())) {
    throw new FullscreenUnsupportedError(
      'FULLSCREEN_UNSUPPORTED: this browser environment cannot enter real fullscreen; no windowed substitute captured.',
    );
  }
  const before = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
  if (before === undefined) throw new Error('Fullscreen capture bridge missing');
  await expect(page.locator('#fullscreenBtn')).toBeVisible();
  await button.click();
  try {
    await expect
      .poll(
        async () =>
          page.evaluate(() => {
            if (document.fullscreenElement === document.getElementById('app')) return 'active';
            return document.getElementById('fullscreenBtn')?.textContent ===
              'Fullscreen unavailable'
              ? 'denied'
              : 'pending';
          }),
        { message: 'Real app fullscreen must activate; no CSS or viewport substitute is accepted' },
      )
      .not.toBe('pending');
  } catch (error) {
    const activated = await page.evaluate(
      () => document.fullscreenElement === document.getElementById('app'),
    );
    if (!activated) {
      throw new FullscreenUnsupportedError(
        `FULLSCREEN_UNSUPPORTED: browser denied or did not activate real fullscreen (${error instanceof Error ? error.message : String(error)}); no windowed substitute captured.`,
      );
    }
    throw error;
  }
  if (!(await page.evaluate(() => document.fullscreenElement === document.getElementById('app')))) {
    throw new FullscreenUnsupportedError(
      'FULLSCREEN_UNSUPPORTED: browser denied the real Fullscreen button request; no windowed substitute captured.',
    );
  }
  await expect(button).toHaveText('Exit Fullscreen');
  await expect(button).toBeFocused();
  if (scene.mobile !== undefined) {
    await expect(page.locator('#app')).toHaveClass(/compact/);
  } else {
    await expect(page.locator('#app')).not.toHaveClass(/compact/);
  }
  await ready(page);
  const viewport = await page.evaluate(() => ({
    width: window.innerWidth,
    height: window.innerHeight,
    screenWidth: window.screen.width,
    screenHeight: window.screen.height,
    fullscreenElement: document.fullscreenElement?.id ?? '',
    maxTouchPoints: navigator.maxTouchPoints,
  }));
  const app = await page.locator('#app').boundingBox();
  const arena = await page.locator('#game').boundingBox();
  if (app === null || arena === null) throw new Error('Fullscreen app/arena bounds missing');
  expect(app.width).toBeGreaterThanOrEqual(viewport.width - 1);
  expect(app.height).toBeGreaterThanOrEqual(viewport.height - 1);
  expect(arena.width / arena.height).toBeCloseTo(16 / 9, 2);
  for (const selector of ['#app', '#game', '.hud', '#fullscreenBtn']) {
    await expect(page.locator(selector)).toBeVisible();
    const box = await page.locator(selector).boundingBox();
    if (box === null) throw new Error(`Fullscreen bounds missing: ${selector}`);
    expect(box.x, selector).toBeGreaterThanOrEqual(-1);
    expect(box.y, selector).toBeGreaterThanOrEqual(-1);
    expect(box.x + box.width, selector).toBeLessThanOrEqual(viewport.width + 1);
    expect(box.y + box.height, selector).toBeLessThanOrEqual(viewport.height + 1);
  }
  let touchBounds: unknown = null;
  if (scene.mobile !== undefined) {
    await expect(page.locator('#touchToggle')).toBeChecked();
    await expect(page.locator('#driveZone')).toBeVisible();
    await expect(page.locator('#aimZone')).toBeVisible();
    await expect(page.locator('#driveRest')).toBeVisible();
    await expect(page.locator('#aimRest')).toBeVisible();
    await expect(page.locator('#altBtn')).toBeVisible();
    const driveRest = await page.locator('#driveRest').boundingBox();
    const aimRest = await page.locator('#aimRest').boundingBox();
    const alt = await page.locator('#altBtn').boundingBox();
    if (driveRest === null || aimRest === null || alt === null)
      throw new Error('Fullscreen touch controls missing');
    const free = Math.floor((viewport.width - ((viewport.height - 12) * 16) / 9) / 2) - 6;
    const candidate = Math.min(120, free);
    const expectedGutter = candidate >= 72 ? candidate : 0;
    const gutterClass = await page
      .locator('#touchControls')
      .evaluate((element) => element.classList.contains('gutter'));
    expect(gutterClass).toBe(expectedGutter > 0);
    if (expectedGutter > 0) {
      expect(driveRest.x + driveRest.width).toBeLessThanOrEqual(arena.x + 1);
      expect(aimRest.x).toBeGreaterThanOrEqual(arena.x + arena.width - 1);
      expect(alt.x).toBeGreaterThanOrEqual(arena.x + arena.width - 1);
    } else {
      expect(driveRest.x).toBeLessThan(arena.x + arena.width);
      expect(aimRest.x + aimRest.width).toBeGreaterThan(arena.x);
    }
    expect(aimRest.y - (alt.y + alt.height)).toBeGreaterThanOrEqual(12);
    for (const box of [driveRest, aimRest, alt]) {
      expect(box.x).toBeGreaterThanOrEqual(-1);
      expect(box.y).toBeGreaterThanOrEqual(-1);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width + 1);
      expect(box.y + box.height).toBeLessThanOrEqual(viewport.height + 1);
    }
    touchBounds = { driveRest, aimRest, alt };
  } else {
    await expect(page.locator('#touchToggle')).toHaveCount(0);
    await expect(page.locator('#touchControls')).toBeHidden();
  }
  expect(await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot())).toEqual(before);
  return { viewport, app, arena, touchBounds };
}

export async function exitFullscreenCapture(page: Page, scene: CaptureScene): Promise<void> {
  const before = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
  if (before === undefined) throw new Error('Fullscreen exit bridge missing');
  await expect(page.locator('#fullscreenBtn')).toHaveText('Exit Fullscreen');
  await page.locator('#fullscreenBtn').click();
  await expect
    .poll(async () => page.evaluate(() => document.fullscreenElement === null))
    .toBe(true);
  await expect(page.locator('#fullscreenBtn')).toHaveText('Fullscreen');
  await ready(page);
  if (scene.mobile === undefined) {
    await expect(page.locator('#app')).not.toHaveClass(/compact/);
    await expect(page.locator('#touchToggle')).toHaveCount(0);
    await expect(page.locator('#touchControls')).toBeHidden();
  } else {
    await expect(page.locator('#app')).toHaveClass(/compact/);
    await expect(page.locator('#touchToggle')).toBeChecked();
    await expect(page.locator('#driveZone')).toBeVisible();
    await expect(page.locator('#aimZone')).toBeVisible();
  }
  expect(await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot())).toEqual(before);
}
