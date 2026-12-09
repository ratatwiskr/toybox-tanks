import { expect, test, type Page } from '@playwright/test';

const viewports = [
  { width: 1920, height: 1080, overshoot: 2 },
  { width: 1280, height: 720, overshoot: 2 },
  { width: 1024, height: 768, overshoot: 2 },
  { width: 844, height: 390, overshoot: 2 },
  { width: 667, height: 375, overshoot: 1 },
];

interface HudGroup {
  readonly left: number;
  readonly right: number;
  readonly bottom: number;
}

interface HudMetrics {
  readonly stageTop: number;
  readonly stageHeight: number;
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
    return { stageTop: stageRect.top, stageHeight: stageRect.height, groups };
  });
}

for (const viewport of viewports) {
  test(`HUD pills stay inside the top wall row at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize({ width: viewport.width, height: viewport.height });
    await startCoop(page);
    const metrics = await readHud(page);
    const wallRow = metrics.stageHeight * (50 / 540);
    const pillBottom = Math.max(...metrics.groups.map((group) => group.bottom - metrics.stageTop));
    expect(
      pillBottom,
      `pill bottom ${pillBottom.toFixed(2)} vs wall row ${wallRow.toFixed(2)}`,
    ).toBeLessThanOrEqual(wallRow + viewport.overshoot);

    if (viewport.width === 667) {
      const [p1, room, p2] = metrics.groups;
      if (p1 === undefined || room === undefined || p2 === undefined) {
        throw new Error('Missing HUD groups');
      }
      expect(p1.right, 'P1 overlaps room badge').toBeLessThanOrEqual(room.left + 1);
      expect(room.right, 'room badge overlaps P2').toBeLessThanOrEqual(p2.left + 1);
    }
  });
}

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
