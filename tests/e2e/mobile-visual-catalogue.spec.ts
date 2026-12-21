import { expect, test } from '@playwright/test';

import { CONFIG } from '../../src/config';
import { captureScene } from '../visual/catalogue-page';
import { captureScenes, imageKinds, pendingRecords } from '../visual/catalogue-support';

for (const scene of captureScenes().filter((entry) => entry.mobile !== undefined)) {
  test(`shared mobile capture: ${scene.id}`, async ({ context }) => {
    const record = pendingRecords().find((entry) => entry.scene.id === scene.id);
    if (record === undefined) throw new Error('Mobile scene not registered');
    const views: string[] = [];
    await captureScene(context, record, (kind) => {
      views.push(kind);
      return Promise.resolve();
    });
    expect(views).toEqual(imageKinds(scene));
    expect(record.state?.mode).toBe('solo');
    expect(record.state?.ticks).toBe(0);
    expect(record.state?.state).toBe('playing');
  });
}

test('portrait stays playable and shows a dismissible landscape hint', async ({ page }) => {
  await page.setViewportSize({ width: 640, height: 300 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
    Object.defineProperty(navigator, 'getGamepads', { value: () => [] });
  });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await page.evaluate(() => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Bridge missing');
    bridge.loadScenario('solo');
  });
  await expect(page.locator('#driveZone')).toBeVisible();
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(page.locator('#rotateHint')).toBeVisible();
  await expect(page.locator('#rotateHint')).toContainText('Best in landscape');
  await expect(page.locator('#touchControls')).toBeVisible();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect
    .poll(async () => page.evaluate(() => window.__TOYBOX_TEST__?.snapshot().state))
    .toBe('playing');
  const before = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
  if (before === undefined) throw new Error('Playing snapshot missing');
  const arena = await page.locator('#game').boundingBox();
  if (arena === null) throw new Error('Portrait arena missing');
  expect(arena.width / arena.height).toBeCloseTo(16 / 9, 2);
  const after = await page.evaluate(() => window.__TOYBOX_TEST__?.advanceTicks(1));
  expect(after?.state).toBe('playing');
  expect(after?.time).toBeCloseTo(before.time + CONFIG.fixedStep, 10);
  await page.setViewportSize({ width: 640, height: 300 });
  await expect(page.locator('#rotateHint')).toBeHidden();
  await expect(page.locator('#touchControls')).toBeVisible();
});
