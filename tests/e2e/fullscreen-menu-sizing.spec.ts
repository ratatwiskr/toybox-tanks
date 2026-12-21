import { expect, test, type Page } from '@playwright/test';

interface DialogMetrics {
  readonly width: number;
  readonly height: number;
  readonly font: number;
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
  });
}

async function readDialogMetrics(page: Page): Promise<DialogMetrics> {
  return page.evaluate(() => {
    const dialog = document.querySelector('#dialog');
    const text = document.querySelector('.buttons .wood-btn, .lrow, .level-preview__launch');
    if (dialog === null || text === null) {
      throw new Error('Menu dialog or text control missing');
    }
    const rect = dialog.getBoundingClientRect();
    return {
      width: rect.width,
      height: rect.height,
      font: Number.parseFloat(getComputedStyle(text).fontSize),
    };
  });
}

async function titleMetrics(page: Page): Promise<DialogMetrics> {
  await page.goto('/');
  await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  await ready(page);
  return readDialogMetrics(page);
}

async function levelSelectMetrics(page: Page): Promise<DialogMetrics> {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    bridge.loadScenario('level-select');
  });
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  await ready(page);
  return readDialogMetrics(page);
}

test('menu cards and fonts do not shrink in a fullscreen-sized viewport', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  const titleWindowed = await titleMetrics(page);
  const levelsWindowed = await levelSelectMetrics(page);

  await page.setViewportSize({ width: 1920, height: 1080 });
  const titleFullscreen = await titleMetrics(page);
  const levelsFullscreen = await levelSelectMetrics(page);

  for (const [name, windowed, fullscreen] of [
    ['title', titleWindowed, titleFullscreen],
    ['level select', levelsWindowed, levelsFullscreen],
  ] as const) {
    expect(fullscreen.width, `${name} width`).toBeGreaterThanOrEqual(windowed.width);
    expect(fullscreen.height, `${name} height`).toBeGreaterThanOrEqual(windowed.height);
    expect(fullscreen.font, `${name} font size`).toBeGreaterThanOrEqual(windowed.font);
  }
});

test('fullscreen state alone does not apply compact menu styling', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 0, configurable: true });
  });
  await page.goto('/');
  await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  await ready(page);

  const app = page.locator('#app');
  await expect(app).not.toHaveClass(/compact/);
  const titleBefore = await readDialogMetrics(page);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    bridge.loadScenario('level-select');
  });
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  await ready(page);
  const levelsBefore = await readDialogMetrics(page);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    bridge.loadScenario('menu');
  });
  await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  await ready(page);

  await app.evaluate((element) => {
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => element,
    });
    document.dispatchEvent(new Event('fullscreenchange'));
  });
  await expect(app).not.toHaveClass(/compact/);
  const titleDuring = await readDialogMetrics(page);
  expect(titleDuring.width).toBeGreaterThanOrEqual(titleBefore.width);
  expect(titleDuring.height).toBeGreaterThanOrEqual(titleBefore.height);
  expect(titleDuring.font).toBeGreaterThanOrEqual(titleBefore.font);

  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    bridge.loadScenario('level-select');
  });
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  await ready(page);
  await expect(app).not.toHaveClass(/compact/);
  const levelsDuring = await readDialogMetrics(page);
  expect(levelsDuring.width).toBeGreaterThanOrEqual(levelsBefore.width);
  expect(levelsDuring.height).toBeGreaterThanOrEqual(levelsBefore.height);
  expect(levelsDuring.font).toBeGreaterThanOrEqual(levelsBefore.font);
});
