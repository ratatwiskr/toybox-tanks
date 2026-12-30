import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import { CONFIG } from '../../src/config';
import { STRIKER } from '../../src/sim/chassis';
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
  test('menu, real keyboard movement, pause, resume, and retry @smoke', async ({ page }) => {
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

    await expect(page.locator('#chassis1')).toHaveText('STR');
    await expect(page.locator('#chassis2')).toHaveText('STR');
    await expect(page.locator('#status1')).toBeEmpty();
    await expect(page.locator('#status2')).toBeEmpty();
    await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'coop');
    await expect(page.locator('#hudP1')).toHaveAttribute(
      'data-aim',
      new RegExp(`shells ${String(CONFIG.magazineSize)}/${String(CONFIG.magazineSize)}`),
    );
    await expect(page.locator('#hudP1 .pips s')).toHaveCount(CONFIG.magazineSize);
    await expect(page.locator('#hudP1 .pips s.spent')).toHaveCount(0);
    await expect(page.locator('#minePips1 s')).toHaveCount(STRIKER.mineStock);
    await expect(page.locator('#minePips1 s.spent')).toHaveCount(0);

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

  test('rule option toggles switch labels and survive reopening options', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const friendlyFire = page.getByTestId('friendly-fire-toggle');
    const p1Help = page.getByTestId('easy-p1-toggle');
    const p2Help = page.getByTestId('easy-p2-toggle');
    await expect(friendlyFire).toHaveText('On');
    await expect(p1Help).toHaveText('Off');
    await expect(p2Help).toHaveText('Off');
    await friendlyFire.click();
    await expect(friendlyFire).toHaveText('Off');
    await p1Help.click();
    await expect(p1Help).toHaveText('2 hits');
    await p2Help.click();
    await p2Help.click();
    await p2Help.click();
    await expect(p2Help).toHaveText('Invulnerable');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.getByTestId('friendly-fire-toggle')).toHaveText('Off');
    await expect(page.getByTestId('easy-p1-toggle')).toHaveText('2 hits');
    await expect(page.getByTestId('easy-p2-toggle')).toHaveText('Invulnerable');

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('visual option toggles switch labels and survive reopening options', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    const trails = page.getByTestId('trail-toggle');
    const halos = page.getByTestId('halo-toggle');
    await expect(trails).toHaveText('Trails on');
    await expect(trails).toHaveAttribute('aria-pressed', 'true');
    await expect(halos).toHaveText('Halo guides on');
    await expect(halos).toHaveAttribute('aria-pressed', 'true');
    await trails.focus();
    await trails.press('Enter');
    await expect(trails).toHaveText('Trails off');
    await expect(trails).toHaveAttribute('aria-pressed', 'false');
    await halos.click();
    await expect(halos).toHaveText('Halo guides off');
    await expect(halos).toHaveAttribute('aria-pressed', 'false');
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.getByTestId('trail-toggle')).toHaveText('Trails off');
    await expect(page.getByTestId('halo-toggle')).toHaveText('Halo guides off');

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('visual options redraw trails and halo overlays without changing world state', async ({
    page,
  }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
    await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Test bridge missing');
      bridge.loadVisualScene('shell-trails');
      for (let tick = 0; tick < 12; tick += 1) {
        bridge.advanceTicks(1);
        bridge.render();
      }
    });
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('Options');

    const readState = (): Promise<unknown> =>
      page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
    const trailState = await readState();
    const trailsOn = await canvasSignature(page);
    await page.getByTestId('trail-toggle').click();
    await expect(page.getByTestId('trail-toggle')).toHaveText('Trails off');
    await expect.poll(() => canvasSignature(page)).not.toBe(trailsOn);
    expect(await readState()).toEqual(trailState);

    await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Test bridge missing');
      bridge.loadVisualScene('guide-halos');
      bridge.render();
    });
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await expect(page.locator('#dialogTitle')).toContainText('Options');

    const haloState = await readState();
    const halosOn = await canvasSignature(page);
    await page.getByTestId('halo-toggle').click();
    await expect(page.getByTestId('halo-toggle')).toHaveText('Halo guides off');
    await expect.poll(() => canvasSignature(page)).not.toBe(halosOn);
    expect(await readState()).toEqual(haloState);
    await page.getByTestId('halo-toggle').click();
    await expect.poll(() => canvasSignature(page)).toBe(halosOn);
    expect(await readState()).toEqual(haloState);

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

  test('solo practice can launch any campaign room @smoke', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Solo', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await expect(page.getByRole('button', { name: /Roll out!/ })).toBeVisible();
    await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'solo');
    const silhouetteFill = await page
      .locator('.level-select__tanks-icons .chassis-icon rect')
      .first()
      .evaluate((element) => getComputedStyle(element).fill);
    expect(silhouetteFill).toBe('rgb(74, 144, 217)');

    const targetIndex = MAPS.findIndex((map) => map.name === 'Cork Keep');
    const stage = String(targetIndex + 1).padStart(2, '0');
    const targetRow = page.getByRole('button', { name: `Room ${stage}: Cork Keep` });
    await targetRow.scrollIntoViewIfNeeded();
    await targetRow.click();
    await expect(page.locator('#roomName')).toHaveText('Cork Keep');
    await expect(page.locator('#roomInfo')).toContainText(
      `Room ${String(targetIndex + 1)} / ${String(MAPS.length)}`,
    );

    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#hudP2')).toBeHidden();
    await expect(page.locator('#hud')).toHaveAttribute('data-mode', 'solo');
    await expect(page.locator('#roomName')).toHaveText('Cork Keep');
    await expect(page.locator('#roomInfo')).toContainText(
      `Room ${String(targetIndex + 1)} / ${String(MAPS.length)}`,
    );
    await expect(page.locator('#roomEnemies')).toContainText(/enemies? left/);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Horde Solo opens the arena picker and launches an endless run @smoke', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Horde Solo', exact: true }).click();
    await expect(page.getByTestId('dialog')).toHaveClass(/level-select/);
    await expect(page.getByTestId('hud')).toHaveAttribute('data-run-kind', 'horde');
    await expect(page.getByTestId('hud')).toHaveAttribute('data-mode', 'solo');
    await expect(page.getByTestId('room-info')).toHaveText(/^Arena 1 \/ \d+$/);
    await expect(page.getByTestId('room-enemies')).toContainText(/gates? · endless waves$/);

    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.getByTestId('overlay')).toBeHidden();
    await expect(page.getByTestId('hud')).toHaveAttribute('data-run-kind', 'horde');
    await expect(page.getByTestId('hud')).toHaveAttribute('data-mode', 'solo');
    await expect(page.getByTestId('room-name')).toHaveText(/^Wave \d+$/);
    await expect(page.getByTestId('room-enemies')).toHaveText(/^\d+ alive · \d+ queued$/);
    await expect(page.getByTestId('horde-banner')).toBeVisible();

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('HUD pips follow ready shells for the active player @smoke', async ({ page }) => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#overlay')).toBeHidden();

    const pips = page.locator('#hudP1 .pips s');
    const spent = page.locator('#hudP1 .pips s.spent');
    await expect(pips).toHaveCount(CONFIG.magazineSize);
    await expect(spent).toHaveCount(0);

    await page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      bridge.advanceTicks(2, { commands: [{ x: 0, y: 0, turn: 0, fire: true }] });
    });

    await expect(spent).toHaveCount(1);
    await expect(page.locator('#hudP1')).toHaveAttribute(
      'data-aim',
      new RegExp(`shells ${String(CONFIG.magazineSize - 1)}/${String(CONFIG.magazineSize)}`),
    );
  });

  test('keyboard focus wraps through menu buttons and Escape backs out', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    const solo = page.getByRole('button', { name: 'Solo', exact: true });
    const coop = page.getByRole('button', { name: 'Co-op 2 players', exact: true });
    const hordeSolo = page.getByRole('button', { name: 'Horde Solo', exact: true });
    const hordeCoop = page.getByRole('button', { name: 'Horde Co-op', exact: true });
    const options = page.getByRole('button', { name: 'Options', exact: true });
    const sound = page.getByRole('button', { name: 'Sound on', exact: true });
    const fullscreen = page.getByRole('button', { name: 'Fullscreen', exact: true });

    await expect(solo).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(fullscreen).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(solo).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await expect(coop).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(hordeSolo).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(hordeCoop).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(options).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(sound).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(fullscreen).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await page.keyboard.press('ArrowUp');
    await expect(options).toBeFocused();

    await page.keyboard.press('Enter');
    await expect(page.locator('#dialogTitle')).toContainText('Options');
    await expect(page.getByRole('button', { name: 'Back', exact: true })).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(
      page.locator('.options-panel').getByRole('button', { name: 'Sound on', exact: true }),
    ).toBeFocused();
    const style = page.getByTestId('style-toggle');
    const trails = page.getByTestId('trail-toggle');
    const halos = page.getByTestId('halo-toggle');
    await page.keyboard.press('ArrowDown');
    await expect(style).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(trails).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(halos).toBeFocused();
    const optionMusic = page
      .locator('.options-panel')
      .getByRole('slider', { name: 'Music volume', exact: true });
    const optionEffects = page
      .locator('.options-panel')
      .getByRole('slider', { name: 'Effects volume', exact: true });
    await page.keyboard.press('ArrowDown');
    await expect(optionMusic).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(optionEffects).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(optionMusic).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(halos).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(trails).toBeFocused();
    await page.keyboard.press('ArrowUp');
    await expect(style).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await expect(options).toBeFocused();

    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    await expect(solo).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await expect(coop).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await expect(coop).toBeFocused();

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('level list scrolls natively, keeps the selection in view, and pages by keyboard', async ({
    page,
  }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Solo', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', '0');
    await expect(page.locator('#levelCounter')).toContainText(`1 / ${String(MAPS.length)}`);
    await expect(page.getByRole('button', { name: 'Previous rooms' })).toHaveCount(0);
    await expect(page.getByRole('button', { name: 'Next rooms' })).toHaveCount(0);
    await expect(page.locator('.lprev')).toContainText('Room 01: First Bounce');

    const layout = await page.evaluate(() => {
      const dialog = document.querySelector('#dialog');
      const list = document.querySelector('#levelList');
      if (dialog === null || list === null) {
        throw new Error('Level select layout missing');
      }
      const rows = [...list.querySelectorAll<HTMLElement>('.lrow')];
      const listRect = list.getBoundingClientRect();
      const visibleRows = rows.filter((row) => {
        const rect = row.getBoundingClientRect();
        return rect.top >= listRect.top - 1 && rect.bottom <= listRect.bottom + 1;
      }).length;
      return {
        dialogFits: dialog.scrollHeight <= dialog.clientHeight + 1,
        scrollable: list.scrollHeight > list.clientHeight,
        visibleRows,
        totalRows: rows.length,
      };
    });
    expect(layout.dialogFits).toBe(true);
    expect(layout.scrollable).toBe(true);
    expect(layout.visibleRows).toBeGreaterThan(0);
    expect(layout.visibleRows).toBeLessThan(layout.totalRows);

    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', '1');
    await expect(page.locator('#levelCounter')).toContainText(`2 / ${String(MAPS.length)}`);
    await expect(page.locator('.lprev')).toContainText('Room 02: The Courtyard');

    await page.locator('#levelList').hover();
    const scrollBefore = await page.locator('#levelList').evaluate((el) => el.scrollTop);
    await page.mouse.wheel(0, 120);
    await expect
      .poll(async () => page.locator('#levelList').evaluate((el) => el.scrollTop))
      .toBeGreaterThan(scrollBefore);
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', '1');
    await page.mouse.wheel(0, -240);
    await expect
      .poll(async () => page.locator('#levelList').evaluate((el) => el.scrollTop))
      .toBe(0);

    await page.keyboard.press('ArrowRight');
    const pagedRoom = Number(await page.locator('.lrow--selected').getAttribute('data-room'));
    expect(pagedRoom).toBe(Math.min(1 + layout.visibleRows, MAPS.length - 1));
    await expect(page.locator('.lrow--selected')).toBeInViewport();

    await page.keyboard.press('ArrowLeft');
    const returnedRoom = Math.max(pagedRoom - layout.visibleRows, 0);
    await expect(page.locator('.lrow--selected')).toHaveAttribute(
      'data-room',
      String(returnedRoom),
    );
    await expect(page.locator('.lrow--selected')).toBeInViewport();

    // Enter activates the focused room row, which selects it and moves focus to
    // the explicit launch control. A second Enter launches; browsing never does.
    await page.keyboard.press('Enter');
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await expect(page.getByRole('button', { name: /Roll out!/ })).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('The Courtyard');
    await expect(page.locator('#roomInfo')).toContainText(`Room 2 / ${String(MAPS.length)}`);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('Tab focus on the level list scrolls the focused row into view', async ({ page }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Solo', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    const visibleRows = await page.evaluate(() => {
      const list = document.querySelector('#levelList');
      if (list === null) throw new Error('Level list missing');
      const listRect = list.getBoundingClientRect();
      return [...list.querySelectorAll<HTMLElement>('.lrow')].filter((row) => {
        const rect = row.getBoundingClientRect();
        return rect.top >= listRect.top - 1 && rect.bottom <= listRect.bottom + 1;
      }).length;
    });
    expect(visibleRows).toBeGreaterThan(0);
    await page.locator('.lrow--selected').focus();
    expect(await page.locator('#levelList').evaluate((el) => el.scrollTop)).toBe(0);

    for (let index = 0; index < visibleRows; index += 1) {
      await page.keyboard.press('Tab');
    }

    const focused = await page.evaluate(() => {
      const list = document.querySelector('#levelList');
      const active = document.activeElement;
      if (list === null || !(active instanceof HTMLElement)) {
        throw new Error('Missing focused level row');
      }
      const listRect = list.getBoundingClientRect();
      const rect = active.getBoundingClientRect();
      return {
        room: active.dataset.room ?? '',
        inView: rect.top >= listRect.top - 1 && rect.bottom <= listRect.bottom + 1,
        scrollTop: list.scrollTop,
      };
    });
    expect(focused.room).toBe(String(visibleRows));
    expect(focused.inView).toBe(true);
    expect(focused.scrollTop).toBeGreaterThan(0);

    expect(errors, errors.join('\n')).toEqual([]);
  });

  test('level list reaches the last room and Escape returns focus to the title trigger', async ({
    page,
  }) => {
    const errors = collectErrors(page);

    await page.goto('/');
    await page.getByRole('button', { name: 'Solo', exact: true }).click();
    for (let index = 1; index < MAPS.length; index += 1) {
      await page.keyboard.press('ArrowDown');
    }
    await expect(page.locator('.lrow--selected')).toHaveAttribute(
      'data-room',
      String(MAPS.length - 1),
    );
    await expect(page.locator('.lrow--selected')).toBeInViewport();
    await expect(page.locator('#levelCounter')).toContainText(
      `${String(MAPS.length)} / ${String(MAPS.length)}`,
    );
    await expect(page.locator('.lprev')).toContainText(
      `Room ${String(MAPS.length).padStart(2, '0')}: ${MAPS[MAPS.length - 1]?.name ?? ''}`,
    );

    await page.keyboard.press('Escape');
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
    await expect(page.getByRole('button', { name: 'Solo', exact: true })).toBeFocused();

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

    await page.getByRole('button', { name: 'Room 02: The Courtyard' }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.getByRole('heading', { name: 'Switch rooms?', exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Switch room', exact: true }).click();
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText('The Courtyard');
    await expect(page.locator('#roomInfo')).toContainText(`Room 2 / ${String(MAPS.length)}`);

    expect(errors, errors.join('\n')).toEqual([]);
  });
});
