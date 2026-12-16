import { expect, test, type Page } from '@playwright/test';

const viewports = [
  { width: 1920, height: 1080, overshoot: 2 },
  { width: 1280, height: 720, overshoot: 2 },
  { width: 1024, height: 768, overshoot: 2 },
  { width: 844, height: 390, overshoot: 2 },
  { width: 667, height: 375, overshoot: 1 },
  { width: 640, height: 300, overshoot: 1 },
];

interface HudGroup {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
}

interface HudMetrics {
  readonly stageTop: number;
  readonly stageHeight: number;
  readonly stageWidth: number;
  readonly stageLeft: number;
  readonly stageRight: number;
  readonly scrollWidth: number;
  readonly scrollHeight: number;
  readonly innerWidth: number;
  readonly innerHeight: number;
  readonly groups: readonly HudGroup[];
}

async function startCoop(page: Page): Promise<void> {
  await page.goto('/');
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
}

function readHud(page: Page): Promise<HudMetrics> {
  return page.evaluate(() => {
    const stage = document.querySelector('#stage');
    if (!(stage instanceof HTMLElement)) throw new Error('Missing stage');
    const stageRect = stage.getBoundingClientRect();
    const groups = ['#hudP1', '.pill.room', '#hudP2'].map((selector) => {
      const element = stage.querySelector(selector);
      if (!(element instanceof HTMLElement)) throw new Error(selector);
      const rect = element.getBoundingClientRect();
      return { left: rect.left, right: rect.right, bottom: rect.bottom };
    });
    return {
      stageTop: stageRect.top,
      stageHeight: stageRect.height,
      stageWidth: stageRect.width,
      stageLeft: stageRect.left,
      stageRight: stageRect.right,
      scrollWidth: document.documentElement.scrollWidth,
      scrollHeight: document.documentElement.scrollHeight,
      innerWidth,
      innerHeight,
      groups,
    };
  });
}

for (const viewport of viewports) {
  test(`HUD pills stay inside the top wall row at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await startCoop(page);
    const metrics = await readHud(page);
    expect(metrics.scrollWidth, 'page scroll width').toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.scrollHeight, 'page scroll height').toBeLessThanOrEqual(metrics.innerHeight);
    expect(metrics.stageWidth / metrics.stageHeight).toBeCloseTo(16 / 9, 2);
    expect(metrics.stageLeft).toBeGreaterThanOrEqual(0);
    expect(metrics.stageTop).toBeGreaterThanOrEqual(0);
    expect(metrics.stageRight).toBeLessThanOrEqual(metrics.innerWidth);
    expect(metrics.stageTop + metrics.stageHeight).toBeLessThanOrEqual(metrics.innerHeight);
    const wallRow = metrics.stageHeight * (50 / 540);
    const pillBottom = Math.max(...metrics.groups.map((group) => group.bottom - metrics.stageTop));
    expect(
      pillBottom,
      `pill bottom ${pillBottom.toFixed(2)} vs wall row ${wallRow.toFixed(2)}`,
    ).toBeLessThanOrEqual(wallRow + viewport.overshoot);

    if (viewport.width === 667 || viewport.width === 640) {
      const [p1, room, p2] = metrics.groups;
      if (p1 === undefined || room === undefined || p2 === undefined) {
        throw new Error('Missing HUD groups');
      }
      expect(p1.right, 'P1 overlaps room badge').toBeLessThanOrEqual(room.left + 1);
      expect(room.right, 'room badge overlaps P2').toBeLessThanOrEqual(p2.left + 1);
    }
  });
}

test('pause overlay covers the HUD', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await startCoop(page);
  const pill = page.locator('#hudP1');
  const box = await pill.boundingBox();
  if (box === null) throw new Error('Missing HUD pill');
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  const covered = await page.evaluate(
    (point) => {
      const overlay = document.querySelector('#overlay');
      const hit = document.elementFromPoint(point.x, point.y);
      return overlay !== null && hit !== null && overlay.contains(hit);
    },
    { x: box.x + box.width / 2, y: box.y + box.height / 2 },
  );
  expect(covered, 'HUD must sit below the pause overlay').toBe(true);
});

test('menu button meets the desktop tap target', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  const box = await page.locator('#pauseBtn').boundingBox();
  if (box === null) throw new Error('Missing menu button');
  expect(box.width).toBeGreaterThanOrEqual(32);
  expect(box.height).toBeGreaterThanOrEqual(32);
});

test('menu button meets the touch tap target', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 2 });
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  const box = await page.locator('#pauseBtn').boundingBox();
  if (box === null) throw new Error('Missing menu button');
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test('menu button does not keep focus, so P2 Enter fires instead of pausing', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await startCoop(page);
  const menu = page.locator('#pauseBtn');
  await expect(menu).toHaveAttribute('aria-label', 'Menu');
  await expect(menu).toHaveAttribute('tabindex', '-1');
  const shots = () =>
    page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      return bridge.snapshot().shots;
    });
  const before = await shots();

  await menu.click();
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(menu).not.toBeFocused();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(menu).not.toBeFocused();

  await page.keyboard.down('Enter');
  try {
    await expect.poll(shots).toBe(before + 1);
  } finally {
    await page.keyboard.up('Enter');
  }
  await expect(page.locator('#overlay')).toBeHidden();
});
