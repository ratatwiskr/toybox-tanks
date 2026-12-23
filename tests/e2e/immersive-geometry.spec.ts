import { expect, test } from '@playwright/test';

test('expanded fallback keeps the arena size and restores the normal layout', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
    Object.defineProperty(Element.prototype, 'requestFullscreen', {
      configurable: true,
      value: undefined,
    });
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 5 });
  });
  await page.setViewportSize({ width: 844, height: 390 });
  await page.goto('/');
  const app = page.locator('#app');
  const button = page.locator('#fullscreenBtn');
  const stage = page.locator('#stage');
  await expect(app).toHaveClass(/compact/);
  const original = await stage.boundingBox();
  if (original === null) throw new Error('Missing arena');
  await button.click();
  await expect(app).toHaveClass(/immersive/);
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('.options-panel')).toBeVisible();
  await expect(page.locator('header, footer, #status')).toHaveCount(0);

  async function assertGeometry(expectFullscreenItem: boolean): Promise<void> {
    await expect(page.locator('.hud')).toBeVisible();
    if (expectFullscreenItem) {
      await expect(button).toBeVisible();
    }
    await expect
      .poll(() =>
        page.evaluate(() => {
          const rect = (selector: string): DOMRect => {
            const element = document.querySelector(selector);
            if (element === null) throw new Error(selector);
            return element.getBoundingClientRect();
          };
          const hud = rect('.hud');
          const arena = rect('#stage');
          const dialog = rect('#dialog');
          return (
            hud.left >= arena.left - 1 &&
            hud.right <= arena.right + 1 &&
            hud.top >= arena.top - 1 &&
            hud.bottom <= arena.bottom + 1 &&
            arena.left >= -1 &&
            arena.top >= -1 &&
            arena.right <= innerWidth + 1 &&
            arena.bottom <= innerHeight + 1 &&
            arena.width > 0 &&
            arena.height > 0 &&
            Math.abs(arena.width / arena.height - 16 / 9) < 0.02 &&
            dialog.top >= arena.top - 1 &&
            dialog.bottom <= arena.bottom + 1 &&
            document.documentElement.scrollWidth <= innerWidth + 1 &&
            document.documentElement.scrollHeight <= innerHeight + 1
          );
        }),
      )
      .toBe(true);
  }

  await assertGeometry(false);
  // The touch controls no longer reserve pads beside the arena, so the
  // pseudo-fullscreen fallback must keep the same arena size rather than
  // reclaiming space. Both modes derive the stage from the same --gut value.
  await expect
    .poll(async () => {
      const expanded = await stage.boundingBox();
      if (expanded === null) return Infinity;
      return Math.max(
        Math.abs(expanded.width - original.width),
        Math.abs(expanded.height - original.height),
      );
    })
    .toBeLessThan(1);
  await page.screenshot({ path: test.info().outputPath('expanded-touch-landscape.png') });
  await page.setViewportSize({ width: 932, height: 430 });
  await assertGeometry(false);
  await page.setViewportSize({ width: 844, height: 390 });
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  await expect(page.locator('.options-panel')).toHaveCount(0);
  await button.click();
  await expect(app).not.toHaveClass(/immersive/);
  await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  await expect
    .poll(async () => {
      const restored = await stage.boundingBox();
      return restored === null ? Infinity : Math.abs(restored.height - original.height);
    })
    .toBeLessThan(1);
  await button.click();
  await expect(app).toHaveClass(/immersive/);
  await expect(page.locator('.options-panel')).toHaveCount(0);
  await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  await assertGeometry(true);
  expect(errors).toEqual([]);
});
