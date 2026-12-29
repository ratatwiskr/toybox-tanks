import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { expect, test, type Page } from '@playwright/test';

async function canvasSignature(page: Page): Promise<number> {
  return page.locator('#game').evaluate((node) => {
    const canvas = node as HTMLCanvasElement;
    const context = canvas.getContext('2d');
    if (context === null) {
      throw new Error('Canvas 2D context missing');
    }
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let hash = 2166136261;
    for (let index = 0; index < data.length; index += 17) {
      hash = Math.imul(hash ^ (data[index] ?? 0), 16777619) >>> 0;
    }
    return hash;
  });
}

test.describe('single-file release smoke', () => {
  test('opens the standalone HTML from file://', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      errors.push(`pageerror: ${error.message}`);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console: ${message.text()}`);
      }
    });

    const url = pathToFileURL(resolve('dist-single/index.html')).href;
    await page.goto(url);
    await expect(page).toHaveTitle(/Toybox Tanks/);
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await expect(page.locator('#game')).toBeVisible();

    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('switches style from file:// without network requests', async ({ page }) => {
    const errors: string[] = [];
    const network: string[] = [];
    page.on('pageerror', (error) => {
      errors.push(`pageerror: ${error.message}`);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console: ${message.text()}`);
      }
    });
    page.on('request', (request) => {
      const url = request.url();
      if (!url.startsWith('file:') && !url.startsWith('data:') && !url.startsWith('blob:')) {
        network.push(url);
      }
    });

    const url = pathToFileURL(resolve('dist-single/index.html')).href;
    await page.goto(url);
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const style = page.getByTestId('style-toggle');
    await expect(style).toHaveText('Default');
    const defaultSignature = await canvasSignature(page);

    await style.click();
    await expect(style).toHaveText('Example');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    await style.click();
    await expect(style).toHaveText('Iron Curtain Steppe');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    await style.click();
    await expect(style).toHaveText('Night Workbench');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    await style.click();
    await expect(style).toHaveText('Default');
    await expect.poll(() => canvasSignature(page)).toBe(defaultSignature);

    await style.click();
    await expect(style).toHaveText('Example');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    expect(network).toEqual([]);
    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('does not expose the test bridge from the single-file release', async ({ page }) => {
    const url = pathToFileURL(resolve('dist-single/index.html')).href;
    await page.goto(`${url}?test=1`);
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');

    const exposed = await page.evaluate(() => '__TOYBOX_TEST__' in window);
    expect(exposed).toBe(false);
  });
});
