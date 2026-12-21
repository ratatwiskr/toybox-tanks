import { expect, test } from '@playwright/test';

test('fullscreen button falls back to immersive mode without Element Fullscreen', async ({
  page,
}) => {
  const pageErrors: string[] = [];
  page.on('pageerror', (error) => {
    pageErrors.push(error.message);
  });

  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', {
      configurable: true,
      get: () => false,
    });
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
  });

  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();

  const app = page.locator('#app');
  const fullscreen = page.locator('#fullscreenBtn');
  const canvas = page.locator('#game');

  await expect(fullscreen).toBeVisible();
  await expect(fullscreen).toBeEnabled();
  await expect(app).not.toHaveClass(/immersive/);

  await fullscreen.click();

  await expect(app).toHaveClass(/immersive/);
  await expect(app).not.toHaveClass(/compact/);
  await expect(canvas).toBeVisible();
  await expect(fullscreen).toHaveText('Exit Fullscreen');
  await expect(fullscreen).toBeEnabled();

  await fullscreen.click();

  await expect(app).not.toHaveClass(/immersive/);
  await expect(canvas).toBeVisible();
  await expect(fullscreen).toHaveText('Fullscreen');
  await expect(fullscreen).toBeEnabled();

  expect(pageErrors).toEqual([]);
});

test('pause menu Exit Fullscreen exits immersive fullscreen', async ({ page }) => {
  await page.addInitScript(() => {
    Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
    delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await page.locator('#fullscreenBtn').click();
  await expect(page.locator('#app')).toHaveClass(/immersive/);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  const exit = page.getByRole('button', { name: 'Exit Fullscreen', exact: true });
  await expect(exit).toBeVisible();
  await exit.click();
  await expect(page.locator('#app')).not.toHaveClass(/immersive/);
  await expect(page.getByRole('button', { name: 'Exit Fullscreen', exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
});
