import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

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

async function openPausedOptions(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.getByTestId('overlay')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#dialogTitle')).toContainText('Options');
}

test.describe('switchable styles', () => {
  test('cycles style with keyboard, mouse, and last-choice-wins over a paused match', async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      errors.push(`pageerror: ${error.message}`);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console: ${message.text()}`);
      }
    });

    await page.goto('/');
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await openPausedOptions(page);

    const style = page.getByTestId('style-toggle');
    await expect(style).toHaveText('Default');
    const before = await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Test bridge missing');
      return bridge.snapshot();
    });
    const defaultSignature = await canvasSignature(page);

    await style.focus();
    await style.press('Enter');
    await expect(style).toHaveText('Example');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    const after = await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Test bridge missing');
      return bridge.snapshot();
    });
    expect(after).toEqual(before);

    await style.click();
    await expect(style).toHaveText('Iron Curtain Steppe');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    await style.click();
    await expect(style).toHaveText('Night Workbench');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    await style.click();
    await expect(style).toHaveText('Default');
    await expect.poll(() => canvasSignature(page)).toBe(defaultSignature);

    // Rapid clicks must settle on the last requested style.
    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-testid="style-toggle"]');
      if (button === null) throw new Error('Style button missing');
      button.click();
      button.click();
      button.click();
    });
    await expect(style).toHaveText('Night Workbench');
    await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

    await page.evaluate(() => {
      const button = document.querySelector<HTMLButtonElement>('[data-testid="style-toggle"]');
      if (button === null) throw new Error('Style button missing');
      button.click();
    });
    await expect(style).toHaveText('Default');
    await expect.poll(() => canvasSignature(page)).toBe(defaultSignature);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('keeps the chosen style across restart and room change', async ({ page }) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => {
      errors.push(`pageerror: ${error.message}`);
    });
    page.on('console', (message) => {
      if (message.type() === 'error') {
        errors.push(`console: ${message.text()}`);
      }
    });

    await page.goto('/');
    await openPausedOptions(page);
    const style = page.getByTestId('style-toggle');
    await style.click();
    await expect(style).toHaveText('Example');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    await page.getByRole('button', { name: 'Restart room', exact: true }).click();
    await expect(page.getByTestId('overlay')).toBeHidden();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.getByTestId('style-toggle')).toHaveText('Example');
    await page.getByRole('button', { name: 'Back', exact: true }).click();

    await page.getByRole('button', { name: 'Choose room', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await page.getByRole('button', { name: /^Room 02:/ }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await page.getByRole('button', { name: 'Switch room', exact: true }).click();
    await expect(page.getByTestId('overlay')).toBeHidden();
    await page.keyboard.press('Escape');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.getByTestId('style-toggle')).toHaveText('Example');

    expect(errors, errors.join('\n')).toEqual([]);
  });
});

test('renders the SVG atlas under default, example, iron curtain steppe, and night workbench styles', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });

  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  const state = await page.evaluate(async () => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    await bridge.setTheme('default');
    bridge.loadVisualScene('svg-atlas');
    bridge.render();
    return bridge.snapshot();
  });
  expect(state.players.length).toBeGreaterThanOrEqual(2);
  expect(state.effects).toHaveLength(9);
  const defaultSignature = await canvasSignature(page);
  expect(defaultSignature).not.toBe(0);

  await page.evaluate(async () => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    await bridge.setTheme('example');
    bridge.render();
  });
  await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

  await page.evaluate(async () => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    await bridge.setTheme('iron-curtain-steppe');
    bridge.render();
  });
  await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);

  await page.evaluate(async () => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) throw new Error('Test bridge missing');
    await bridge.setTheme('night-workbench');
    bridge.render();
  });
  await expect.poll(() => canvasSignature(page)).not.toBe(defaultSignature);
  expect(errors, errors.join('\n')).toEqual([]);
});

test.describe('switchable styles on touch', () => {
  test.use({ hasTouch: true });

  test('taps the style toggle in compact touch Options', async ({ page }) => {
    await page.setViewportSize({ width: 844, height: 390 });
    await page.addInitScript(() => {
      Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Options', exact: true }).tap();
    const style = page.getByTestId('style-toggle');
    await style.scrollIntoViewIfNeeded();
    await expect(style).toHaveText('Default');
    await style.tap();
    await expect(style).toHaveText('Example');
    await style.tap();
    await expect(style).toHaveText('Iron Curtain Steppe');
    await style.tap();
    await expect(style).toHaveText('Night Workbench');
    await style.tap();
    await expect(style).toHaveText('Default');
  });
});
