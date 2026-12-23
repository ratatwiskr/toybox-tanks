import { expect, test, type Page } from '@playwright/test';

import type { BridgeSnapshot } from './support/bridge';

async function ticks(page: Page, count = 1): Promise<BridgeSnapshot> {
  return page.evaluate((amount) => {
    const bridge = window.__TOYBOX_TEST__;
    if (bridge === undefined) {
      throw new Error('Test bridge missing');
    }
    return bridge.advanceTicks(amount, { sampleInput: true });
  }, count);
}

async function frames(page: Page): Promise<void> {
  await page.evaluate(
    () =>
      new Promise<void>((resolve) => {
        requestAnimationFrame(() => {
          requestAnimationFrame(() => {
            resolve();
          });
        });
      }),
  );
}

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 900, height: 440 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
  });
});

test('native Chromium touch drives and aims both floating zones, hold-fires, then taps once @smoke', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#touchToggle')).toBeChecked();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  const before = await ticks(page);
  expect(before.players).toHaveLength(1);
  await expect(page.locator('#driveZone')).toBeVisible();
  await expect(page.locator('#aimZone')).toBeVisible();
  await expect(page.locator('.p2')).toBeHidden();
  const app = await page.locator('#app').boundingBox();
  const arena = await page.locator('#game').boundingBox();
  if (app === null || arena === null) {
    throw new Error('Missing mobile controls or arena');
  }
  expect(arena.width / arena.height).toBeCloseTo(16 / 9, 2);
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const left = { x: app.x + app.width * 0.16, y: arena.y + arena.height * 0.55, id: 1 };
  const right = { x: app.x + app.width * 0.66, y: arena.y + arena.height * 0.55, id: 2 };
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [left, right],
  });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { ...left, x: left.x + 15 },
      { ...right, x: right.x + 15 },
    ],
  });
  await expect(page.locator('#driveZone')).toHaveClass(/engaged/);
  await expect(page.locator('#aimZone')).toHaveClass(/engaged/);
  const thumb = await page.locator('#driveZone .touch-thumb').evaluate((element) => ({
    inline: (element as HTMLElement).style.transform,
    computed: getComputedStyle(element).transform,
  }));
  expect(thumb.inline.endsWith('))')).toBe(true);
  expect(thumb.computed).not.toBe('none');
  expect(thumb.computed).not.toBe('matrix(1, 0, 0, 1, -22, -22)');
  const held = await ticks(page, 5);
  const initial = before.players[0];
  const moved = held.players[0];
  if (initial === undefined || moved === undefined) {
    throw new Error('Solo player missing');
  }
  expect(moved.x).toBeGreaterThan(initial.x);
  expect(moved.angle).toBeGreaterThan(initial.angle);
  expect(held.shots).toBe(0);

  // More than 0.85 of the 56px radius hold-fires while the thumb stays down.
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [
      { ...left, x: left.x + 15 },
      { ...right, x: right.x + 50 },
    ],
  });
  await frames(page);
  await expect(page.locator('#aimZone')).toHaveClass(/firing/);
  await expect(page.locator('#aimZone .touch-hold-ring')).toBeVisible();
  const autoFired = await ticks(page, 1);
  expect(autoFired.shots).toBe(1);

  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const released = await ticks(page, 2);
  expect(released.players[0]?.x).toBeCloseTo(autoFired.players[0]?.x ?? 0, 8);
  expect(released.players[0]?.angle).toBeCloseTo(autoFired.players[0]?.angle ?? 0, 8);
  expect(released.shots).toBe(1);
  // Let the hold-fired shell's cooldown expire so the tap is not discarded.
  await ticks(page, 40);
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(page);
  expect((await ticks(page)).shots).toBe(2);
  expect((await ticks(page, 20)).shots).toBe(2);
  await session.detach();
  expect(errors).toEqual([]);
});

test('aiming below hold-fire threshold does not fire, and Hold to fire can be disabled', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  const app = await page.locator('#app').boundingBox();
  const arena = await page.locator('#game').boundingBox();
  if (app === null || arena === null) throw new Error('Missing mobile controls or arena');
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const right = { x: app.x + app.width * 0.66, y: arena.y + arena.height * 0.55, id: 2 };

  // 30px is below the default 47.6px start threshold, so this should aim but not hold-fire.
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...right, x: right.x + 30 }],
  });
  await frames(page);
  await expect(page.locator('#aimZone')).toHaveClass(/engaged/);
  await expect(page.locator('#aimZone')).not.toHaveClass(/firing/);
  await expect(page.locator('#aimZone .touch-hold-ring')).toBeVisible();
  const aimed = await ticks(page, 5);
  expect(aimed.shots).toBe(0);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect((await ticks(page, 2)).shots).toBe(0);

  // Disable hold-fire in Options; aim drags should not fire, but taps still must.
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await page.locator('#holdFireToggle').uncheck();
  await expect(page.locator('#holdFireDistance')).toBeDisabled();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();

  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...right, x: right.x + 55 }],
  });
  await frames(page);
  await expect(page.locator('#aimZone')).not.toHaveClass(/firing/);
  expect((await ticks(page, 3)).shots).toBe(0);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  expect((await ticks(page, 2)).shots).toBe(0);

  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [right] });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(page);
  expect((await ticks(page)).shots).toBe(1);
  await session.detach();
  expect(errors).toEqual([]);
});

test('secondary touch button lays a mine and detonates it on the next press', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  expect((await ticks(page)).mines).toEqual([]);
  const alt = await page.locator('#altBtn').boundingBox();
  if (alt === null) {
    throw new Error('Missing secondary touch button');
  }
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const point = { x: alt.x + alt.width / 2, y: alt.y + alt.height / 2, id: 1 };
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [point],
  });
  await expect(page.locator('#altBtn')).toHaveClass(/engaged/);
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(page.locator('#altBtn')).not.toHaveClass(/engaged/);
  const laid = await ticks(page);
  expect(laid.mines.filter((mine) => !mine.dead)).toHaveLength(1);
  expect(laid.mines[0]?.owner).toBe('p1');
  await ticks(page);

  await session.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [point],
  });
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  const detonated = await ticks(page);
  expect(detonated.mines.filter((mine) => !mine.dead)).toEqual([]);
  await session.detach();
  expect(errors).toEqual([]);
});

test('portrait stays playable with a dismissible landscape hint', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewportSize({ width: 440, height: 900 });
  await page.goto('/');
  const hint = page.locator('#rotateHint');
  await expect(hint).toBeHidden();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await expect(hint).toBeHidden();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await ticks(page);
  await expect(hint).toBeVisible();
  await expect(hint).toContainText('Best in landscape');
  await expect(page.locator('#touchControls')).toBeVisible();
  await expect(page.locator('#overlay')).toBeHidden();
  expect(await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot().state)).toBe('playing');
  const userSelect = await page.evaluate(() => ({
    rest: getComputedStyle(document.querySelector('.touch-rest-label') ?? document.body).userSelect,
    alt: getComputedStyle(document.querySelector('#altBtn') ?? document.body).userSelect,
    hint: getComputedStyle(document.querySelector('#rotateHint') ?? document.body).userSelect,
  }));
  expect(userSelect).toEqual({ rest: 'none', alt: 'none', hint: 'none' });

  const app = await page.locator('#app').boundingBox();
  const arena = await page.locator('#game').boundingBox();
  const hintBox = await hint.boundingBox();
  const driveRest = await page.locator('#driveRest').boundingBox();
  const aimRest = await page.locator('#aimRest').boundingBox();
  const alt = await page.locator('#altBtn').boundingBox();
  if (
    app === null ||
    arena === null ||
    hintBox === null ||
    driveRest === null ||
    aimRest === null ||
    alt === null
  ) {
    throw new Error('Missing portrait layout bounds');
  }
  expect(arena.width / arena.height).toBeCloseTo(16 / 9, 2);
  expect(hintBox.y).toBeGreaterThanOrEqual(arena.y + arena.height);
  for (const box of [driveRest, aimRest, alt]) {
    expect(box.y).toBeGreaterThanOrEqual(arena.y + arena.height - 1);
  }

  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const point = { x: app.x + app.width * 0.25, y: arena.y + arena.height + 40, id: 1 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await expect(page.locator('#driveZone')).toHaveClass(/engaged/);
  expect((await ticks(page, 3)).state).toBe('playing');
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();

  await page.locator('#rotateDismiss').click();
  await expect(hint).toBeHidden();
  expect((await ticks(page, 1)).state).toBe('playing');
  await page.setViewportSize({ width: 900, height: 440 });
  await expect(hint).toBeHidden();
  await page.setViewportSize({ width: 440, height: 900 });
  await expect(hint).toBeHidden();

  // Dismissal survives a reload through touch settings storage.
  await page.reload();
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await page.setViewportSize({ width: 440, height: 900 });
  await expect(page.locator('#rotateHint')).toBeHidden();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await ticks(page);
  await expect(page.locator('#rotateHint')).toBeHidden();
  expect(errors).toEqual([]);
});

test('touching picker Back and Resume cannot fire the floating aim zone', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  const paused = await ticks(page, 2);
  expect(paused.shots).toBe(0);

  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });

  async function tap(selector: string): Promise<void> {
    const box = await page.locator(selector).boundingBox();
    if (box === null) throw new Error(`Missing control ${selector}`);
    const point = { x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 };
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  await page.keyboard.press('Escape');
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  await tap('button[data-action="levels"]');
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  expect(await ticks(page, 0)).toEqual({ ...paused, state: 'paused' });

  await tap('.lrow[data-room="1"]');
  await tap('button[data-action="launch"]');
  await expect(page.getByRole('heading', { name: 'Switch rooms?', exact: true })).toBeVisible();
  expect(await ticks(page, 0)).toEqual({ ...paused, state: 'paused' });

  await tap('button[data-action="confirm-cancel"]');
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  expect(await ticks(page, 0)).toEqual({ ...paused, state: 'paused' });

  await tap('button[data-action="back-modes"]');
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  expect(await ticks(page, 0)).toEqual({ ...paused, state: 'paused' });

  await tap('button[data-action="resume"]');
  await expect(page.locator('#overlay')).toBeHidden();
  const resumed = await ticks(page, 4);
  expect(resumed.state).toBe('playing');
  expect(resumed.shots).toBe(0);
  await session.detach();
});

test('blur, orientation and fullscreen changes clear held zones and the mine button', async ({
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { value: 3, configurable: true });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();

  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 3 });
  const layer = page.locator('#touchControls');
  const drive = page.locator('#driveZone');
  const aim = page.locator('#aimZone');
  const alt = page.locator('#altBtn');

  async function holdEverything(): Promise<void> {
    const app = await page.locator('#app').boundingBox();
    const altBox = await alt.boundingBox();
    if (app === null || altBox === null) throw new Error('Missing touch controls');
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [
        { x: app.x + app.width * 0.25, y: app.y + app.height * 0.7, id: 1 },
        { x: app.x + app.width * 0.75, y: app.y + app.height * 0.7, id: 2 },
        { x: altBox.x + altBox.width / 2, y: altBox.y + altBox.height / 2, id: 3 },
      ],
    });
    await expect(drive).toHaveClass(/engaged/);
    await expect(aim).toHaveClass(/engaged/);
    await expect(alt).toHaveClass(/engaged/);
  }

  async function expectCleared(): Promise<void> {
    await expect(drive).not.toHaveClass(/engaged/);
    await expect(aim).not.toHaveClass(/engaged/);
    await expect(alt).not.toHaveClass(/engaged/);
  }

  await holdEverything();
  await page.evaluate(() => window.dispatchEvent(new Event('blur')));
  await expectCleared();
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  // A held alt press lays a mine; with PR 3 one-hit friendly fire, detonating it
  // on the next hold would end the run before these clearance checks.
  await page.keyboard.press('r');
  await expect(page.locator('#overlay')).toBeHidden();

  await holdEverything();
  await page.setViewportSize({ width: 390, height: 844 });
  await expectCleared();
  await expect(page.locator('#rotateHint')).toBeVisible();
  await expect(layer).toBeVisible();
  await expect(page.locator('#overlay')).toBeHidden();
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.setViewportSize({ width: 900, height: 440 });
  await expect(page.locator('#rotateHint')).toBeHidden();

  const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!fullscreenEnabled, 'Real Fullscreen API is unavailable in this browser environment.');
  await page.keyboard.press('Escape');
  await page.locator('#fullscreenBtn').click();
  await expect
    .poll(async () => page.evaluate(() => document.fullscreenElement?.id ?? ''))
    .toBe('app');
  await page.getByRole('button', { name: 'Resume', exact: true }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.keyboard.press('r');
  await expect(page.locator('#overlay')).toBeHidden();
  await holdEverything();
  await page.evaluate(async () => {
    await document.exitFullscreen();
  });
  await expect
    .poll(async () => page.evaluate(() => document.fullscreenElement === null))
    .toBe(true);
  await expectCleared();
  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await session.detach();
});

for (const touch of [true, false]) {
  test(`tablet co-op routes controllers with Touch P1=${String(touch)}`, async ({ page }) => {
    await page.addInitScript(() => {
      const makePad = (index: number) => ({
        index,
        id: `Synthetic pad ${String(index + 1)}`,
        connected: true,
        axes: [0, 0, 0, 0],
        buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })),
      });
      const first = makePad(0);
      const second = makePad(1);
      Object.defineProperty(navigator, 'getGamepads', { value: () => [first, second] });
      window.addEventListener('test-pad-aim', () => {
        first.axes[2] = 1;
        second.axes[2] = -1;
      });
      window.addEventListener('test-pad-neutral', () => {
        first.axes[2] = 0;
        first.axes[3] = 0;
        second.axes[2] = 0;
        second.axes[3] = 0;
      });
      window.addEventListener('test-pad-aim-down', () => {
        first.axes[2] = 0;
        first.axes[3] = 1;
        second.axes[2] = 0;
        second.axes[3] = 1;
      });
      window.addEventListener('test-pad-disconnect', () => {
        first.connected = false;
      });
      window.addEventListener('test-pad-reconnect', () => {
        first.connected = true;
      });
      window.addEventListener('test-pad-start-down', () => {
        const start = first.buttons[9];
        if (start !== undefined) {
          start.pressed = true;
        }
      });
      window.addEventListener('test-pad-start-up', () => {
        const start = first.buttons[9];
        if (start !== undefined) {
          start.pressed = false;
        }
      });
    });
    await page.goto('/');
    await page.getByRole('button', { name: 'Options', exact: true }).click();
    await page.locator('#touchToggle').setChecked(touch);
    await page.getByRole('button', { name: 'Back', exact: true }).click();
    await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.locator('#hudP2')).toHaveAttribute(
      'data-device',
      new RegExp(touch ? 'Pad 1' : 'Pad 2'),
    );
    const before = await ticks(page);
    expect(before.players).toHaveLength(2);
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-aim')));
    const after = await ticks(page, 5);
    const firstBefore = before.players[0];
    const secondBefore = before.players[1];
    const firstAfter = after.players[0];
    const secondAfter = after.players[1];
    if (!firstBefore || !secondBefore || !firstAfter || !secondAfter) {
      throw new Error('Co-op players missing');
    }
    // Absolute aim snaps to the stick direction in one step: pad 1 points
    // right (0 rad) and pad 2 points left (PI rad) after test-pad-aim.
    if (touch) {
      expect(firstAfter.angle).toBeCloseTo(firstBefore.angle, 8);
      expect(secondAfter.angle).toBeCloseTo(0, 8);
    } else {
      expect(firstAfter.angle).toBeCloseTo(0, 8);
      expect(secondAfter.angle).toBeCloseTo(Math.PI, 8);
    }
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-disconnect')));
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-reconnect')));
    await expect(page.locator('#hudP2')).toHaveAttribute(
      'data-device',
      new RegExp(touch ? 'Pad 1' : 'Pad 2'),
    );
    await expect(page.locator('#overlay')).toBeVisible();
    await page.getByRole('button', { name: 'Resume', exact: true }).click();
    const gated = await ticks(page, 3);
    expect(gated.players[0]?.angle).toBeCloseTo(firstAfter.angle, 8);
    expect(gated.players[1]?.angle).toBeCloseTo(secondAfter.angle, 8);
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-neutral')));
    await ticks(page);
    // Aim down after re-arming so the snap is observable: the gated player
    // already points at the original aim direction.
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-aim-down')));
    const rearmed = await ticks(page, 2);
    expect(rearmed.players[1]?.angle).toBeCloseTo(Math.PI / 2, 8);
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-start-down')));
    await expect(page.locator('#overlay')).toBeVisible();
    await frames(page);
    expect((await ticks(page)).state).toBe('paused');
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-start-up')));
    await frames(page);
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-start-down')));
    await expect(page.locator('#overlay')).toBeHidden();
    await frames(page);
    expect((await ticks(page)).state).toBe('playing');
    await page.evaluate(() => window.dispatchEvent(new Event('test-pad-start-up')));
  });
}

test('Mortar hides the mine button and forces hold-to-fire', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?tanks=mortar,striker');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#holdFireToggle')).toBeChecked();
  await expect(page.locator('#holdFireToggle')).toBeDisabled();
  await expect(page.locator('#holdFireDistance')).toBeDisabled();
  await expect(page.locator('#holdFireDistanceRow')).toBeHidden();
  await expect(page.getByText(/Hold to fire is forced for Mortar/)).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#driveZone')).toBeVisible();
  await expect(page.locator('#altBtn')).toBeHidden();
  const started = await ticks(page);
  expect(started.players[0]?.chassis).toBe('mortar');
  expect(errors).toEqual([]);
});

test('co-op touch helper is inline and follows the touch toggle', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#touchHelper')).toBeVisible();
  await expect(page.locator('#touchHelper')).toContainText('P1: Touch · P2: Gamepad 1');
  await page.locator('#touchToggle').uncheck();
  await expect(page.locator('#touchHelper')).toContainText('P1: Gamepad 1 · P2: Gamepad 2');
  await expect(page.locator('#touchToggle')).not.toBeChecked();

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await page.keyboard.press('Escape');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#touchHelper')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('pause menu fullscreen item exits real fullscreen', async ({ page }) => {
  await page.goto('/');
  const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
  test.skip(!fullscreenEnabled, 'Real Fullscreen API is unavailable in this browser environment.');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
  await page.locator('#fullscreenBtn').click();
  await expect
    .poll(async () => page.evaluate(() => document.fullscreenElement?.id ?? ''))
    .toBe('app');
  const exit = page.getByRole('button', { name: 'Exit Fullscreen', exact: true });
  await expect(exit).toBeVisible();
  await exit.click();
  await expect
    .poll(async () => page.evaluate(() => document.fullscreenElement === null))
    .toBe(true);
  await expect(page.getByRole('button', { name: 'Fullscreen', exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Pause', exact: true })).toBeVisible();
});

test('Mortar touch fire lobs a pom on release, without a direct shell', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?tanks=mortar,striker');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  expect((await ticks(page)).players[0]?.chassis).toBe('mortar');

  const app = await page.locator('#app').boundingBox();
  const arena = await page.locator('#game').boundingBox();
  if (app === null || arena === null) {
    throw new Error('Missing mobile controls or arena');
  }
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  const aim = { x: app.x + app.width * 0.66, y: arena.y + arena.height * 0.55, id: 2 };
  await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [aim] });
  await session.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ ...aim, x: aim.x + 50 }],
  });
  await frames(page);
  const held = await ticks(page);
  expect(held.poms).toHaveLength(0);
  expect(held.shots).toBe(0);

  await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await frames(page);
  const released = await ticks(page, 2);
  expect(released.poms).toHaveLength(1);
  expect(released.shells).toHaveLength(0);
  expect(released.shots).toBe(0);
  await session.detach();
  expect(errors).toEqual([]);
});

test('Bulwark hides the mine button and keeps the hold-fire setting', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?tanks=bulwark,striker');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#holdFireToggle')).toBeEnabled();
  await expect(page.getByText(/Hold to fire is forced for Mortar/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#driveZone')).toBeVisible();
  await expect(page.locator('#altBtn')).toBeHidden();
  const started = await ticks(page);
  expect(started.players[0]?.chassis).toBe('bulwark');
  expect(started.players[0]?.mines).toBe(0);
  await expect(page.locator('#chassis1')).toHaveText('BLW');
  await expect(page.locator('#pips1')).toBeVisible();
  await expect(page.locator('#minePips1')).toBeHidden();
  await expect(page.locator('#cooldown1')).toBeVisible();
  expect(errors).toEqual([]);
});

test('Decoy hides the mine button and all weapon readouts', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/?tanks=decoy,striker');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#altBtn')).toBeHidden();
  const started = await ticks(page);
  expect(started.players[0]?.chassis).toBe('decoy');
  expect(started.players[0]?.ammo).toBe(0);
  expect(started.players[0]?.mines).toBe(0);
  await expect(page.locator('#chassis1')).toHaveText('DEC');
  await expect(page.locator('#pips1')).toBeHidden();
  await expect(page.locator('#minePips1')).toBeHidden();
  await expect(page.locator('#cooldown1')).toBeHidden();
  expect(errors).toEqual([]);
});

test('pre-launch co-op screens show the touch helper and reuse it from Options', async ({
  page,
}) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/');
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await expect(page.locator('.level-select__helper')).toHaveText('P1: Touch · P2: Gamepad 1');
  await page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }).click();
  await expect(page.locator('.tanks-select__helper')).toHaveText('P1: Touch · P2: Gamepad 1');
  await page.getByRole('button', { name: 'Done', exact: true }).click();
  await expect(page.locator('.level-select__helper')).toBeVisible();
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await expect(page.locator('.level-select__helper')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('hold-fire distance slider keeps slider keys local and lets Up/Down leave', async ({
  page,
}) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  const distance = page.locator('#holdFireDistance');
  await expect(distance).toBeVisible();
  const before = Number(await distance.inputValue());
  await distance.focus();
  await distance.press('ArrowLeft');
  expect(Number(await distance.inputValue())).toBeCloseTo(before - 0.05, 5);
  await expect(distance).toBeFocused();
  await distance.press('ArrowRight');
  expect(Number(await distance.inputValue())).toBeCloseTo(before, 5);
  await expect(distance).toBeFocused();
  await distance.press('ArrowUp');
  await expect(distance).not.toBeFocused();
});

test('Striker keeps the mine button and the hold-fire setting', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#holdFireToggle')).toBeEnabled();
  await expect(page.getByText(/Hold to fire is forced for Mortar/)).toHaveCount(0);
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#altBtn')).toBeVisible();
  expect((await ticks(page)).players[0]?.chassis).toBe('striker');
});
