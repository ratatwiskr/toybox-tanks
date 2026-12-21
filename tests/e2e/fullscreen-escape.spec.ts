import { expect, test } from '@playwright/test';

test('Escape toggles pause menu without leaving immersive fullscreen', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 0 });
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await page.locator('#fullscreenBtn').click();
  await expect(page.locator('#app')).toHaveClass(/immersive/);
  await expect(page.locator('#app')).not.toHaveClass(/compact/);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#app')).toHaveClass(/immersive/);

  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  await expect(page.locator('#app')).toHaveClass(/immersive/);

  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#app')).toHaveClass(/immersive/);
});
