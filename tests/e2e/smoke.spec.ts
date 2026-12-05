import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { CONFIG } from '../../src/config';
import { MAPS } from '../../src/sim/maps';

interface Point {
  readonly x: number;
  readonly y: number;
}

function collectErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });
  return errors;
}

async function readTank(page: Page, id: string): Promise<Point> {
  const text = await page.locator('#debug').innerText();
  const match = new RegExp(`${id} \\((-?[\\d.]+), (-?[\\d.]+)\\)`).exec(text);
  const x = match?.[1];
  const y = match?.[2];
  if (x === undefined || y === undefined) {
    throw new Error(`Could not read ${id} position from debug output:\n${text}`);
  }
  return { x: Number(x), y: Number(y) };
}

test.describe('Toybox Tanks smoke', () => {
  test('menu, real keyboard movement, pause, resume, and retry', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await expect(page).toHaveTitle(/Toybox Tanks/);
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Co-op 2 players', exact: true })).toBeVisible();
    await expect(page.locator('#game')).toBeVisible();

    const painted = await page.locator('#game').evaluate((node) => {
      const canvas = node as HTMLCanvasElement;
      const context = canvas.getContext('2d');
      if (context === null) {
        return false;
      }
      const pixel = context.getImageData(
        Math.floor(canvas.width / 2),
        Math.floor(canvas.height / 2),
        1,
        1,
      ).data;
      return (pixel[3] ?? 0) > 0;
    });
    expect(painted).toBe(true);

    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await expect(page.getByRole('button', { name: /Roll out!/ })).toBeVisible();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();

    const hearts = Array.from({ length: CONFIG.playerHealth }, () => '♥').join(' ');
    await expect(page.locator('#hp1')).toHaveText(hearts);
    await expect(page.locator('#hp2')).toHaveText(hearts);
    await expect(page.locator('#aim1')).toContainText(
      `shells 0/${String(CONFIG.activeShellLimit)}`,
    );

    await page.keyboard.press('Backquote');
    await expect(page.locator('#debug')).toBeVisible();

    const start = await readTank(page, 'P1');
    await page.keyboard.down('d');
    try {
      await expect
        .poll(async () => (await readTank(page, 'P1')).x, { timeout: 5_000 })
        .toBeGreaterThan(start.x + 10);
    } finally {
      await page.keyboard.up('d');
    }
    const moved = await readTank(page, 'P1');
    expect(moved.y).toBeCloseTo(start.y, 0);

    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay')).toBeHidden();

    await page.keyboard.press('Escape');
    await expect(page.locator('#overlay')).toBeVisible();
    await page.getByRole('button', { name: 'Restart room', exact: true }).click();
    await expect(page.locator('#overlay')).toBeHidden();

    const restarted = await readTank(page, 'P1');
    expect(restarted.x).toBeCloseTo(start.x, 0);
    expect(restarted.y).toBeCloseTo(start.y, 0);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('sound and options share settings across menus', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await expect(page.locator('.tools')).toHaveCount(0);
    const soundOn = page.getByRole('button', { name: 'Sound on', exact: true });
    await expect(soundOn).toHaveAttribute('aria-pressed', 'true');
    await soundOn.click();
    await expect(page.getByRole('button', { name: 'Sound off', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('Options');
    const optionSoundOff = page.getByRole('button', { name: 'Sound off', exact: true });
    await expect(optionSoundOff).toHaveAttribute('aria-pressed', 'false');
    await optionSoundOff.click();
    await expect(page.getByRole('button', { name: 'Sound on', exact: true })).toHaveAttribute(
      'aria-pressed',
      'true',
    );

    const music = page.getByRole('slider', { name: 'Music volume', exact: true });
    await music.focus();
    await music.press('Home');
    await music.press('ArrowRight');
    await expect(music).toHaveValue('0.05');
    const effects = page.getByRole('slider', { name: 'Effects volume', exact: true });
    await effects.focus();
    await effects.press('ArrowLeft');
    await expect(effects).toHaveValue('0.65');

    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');

    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await page.keyboard.press('Escape');

    const pausedSoundOn = page.getByRole('button', { name: 'Sound on', exact: true });
    await expect(pausedSoundOn).toHaveAttribute('aria-pressed', 'true');
    await pausedSoundOn.click();
    await expect(page.getByRole('button', { name: 'Sound off', exact: true })).toHaveAttribute(
      'aria-pressed',
      'false',
    );

    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('solo practice can launch any campaign room', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Solo', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await expect(page.getByRole('button', { name: /Roll out!/ })).toBeVisible();
    await expect(page.locator('#modeInfo')).toContainText('Solo practice');

    await page.getByRole('button', { name: 'Stage 05: Cork Keep' }).click();
    await expect(page.locator('#roomName')).toHaveText('Cork Keep');
    await expect(page.locator('#roomInfo')).toContainText(`Stage 5 / ${String(MAPS.length)}`);

    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#hp2')).toHaveText('— SOLO');
    await expect(page.locator('#modeInfo')).toContainText('Solo practice');
    await expect(page.locator('#roomName')).toHaveText('Cork Keep');
    await expect(page.locator('#roomInfo')).toContainText(`Room 5 / ${String(MAPS.length)}`);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('the pause overlay can choose a different room', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();

    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    await page.getByRole('button', { name: 'Choose room', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await expect(page.getByRole('button', { name: /Roll out!/ })).toBeVisible();

    await page.getByRole('button', { name: 'Stage 02: The Courtyard' }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('The Courtyard');
    await expect(page.locator('#roomInfo')).toContainText(`Room 2 / ${String(MAPS.length)}`);

    expect(errors, errors.join('\n')).toEqual([]);
  });
});
