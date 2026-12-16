import { expect, test, type Locator } from '@playwright/test';

test('drive-zone touches keep focus without commands; pause remains explicit', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Native touch delivery uses Chromium CDP; not iPhone certification.',
  );
  await page.setViewportSize({ width: 900, height: 440 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 2 });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  const snapshot = () =>
    page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      return bridge.advanceTicks(1, { sampleInput: true });
    });
  const before = await snapshot();
  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });

  // Keep control activation on the same native touch path as the missed taps.
  async function tapControl(control: Locator): Promise<void> {
    await expect(control).toBeVisible();
    await expect(control).toBeEnabled();
    await control.scrollIntoViewIfNeeded();
    const box = await control.boundingBox();
    if (box === null) throw new Error('Missing touch control');
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: box.x + box.width / 2, y: box.y + box.height / 2, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }

  try {
    const app = await page.locator('#app').boundingBox();
    if (app === null) throw new Error('Missing app');
    // The full-height zones now cover the play area, so stationary touches are
    // zone gestures rather than background taps. Exercise drive-zone points and
    // an explicit aim-zone right-edge drag that stays below hold-fire and
    // returns before release (dragged => no tap fire). Tap-to-fire is covered by
    // mobile.spec.ts.
    for (const x of [app.x + 2, app.x + app.width * 0.25]) {
      await session.send('Input.dispatchTouchEvent', {
        type: 'touchStart',
        touchPoints: [{ x, y: app.y + app.height - 2, id: 1 }],
      });
      await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      await expect(page.locator('#stage')).toBeFocused();
      const after = await snapshot();
      expect(after.state).toBe('playing');
      expect(after.players[0]?.x).toBe(before.players[0]?.x);
      expect(after.players[0]?.y).toBe(before.players[0]?.y);
      expect(after.players[0]?.angle).toBe(before.players[0]?.angle);
      expect(after.shots).toBe(before.shots);
    }

    const edgeX = app.x + app.width - 2;
    const edgeY = app.y + app.height - 2;
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: edgeX, y: edgeY, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: edgeX + 15, y: edgeY, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      touchPoints: [{ x: edgeX, y: edgeY, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect(page.locator('#stage')).toBeFocused();
    const afterEdge = await snapshot();
    expect(afterEdge.state).toBe('playing');
    expect(afterEdge.players[0]?.x).toBe(before.players[0]?.x);
    expect(afterEdge.players[0]?.y).toBe(before.players[0]?.y);
    expect(afterEdge.players[0]?.angle).toBe(before.players[0]?.angle);
    expect(afterEdge.shots).toBe(before.shots);
    await tapControl(page.locator('#pauseBtn'));
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#dialogText')).toHaveText(
      'No shells move while paused. Press R for a shared retry.',
    );
    expect((await snapshot()).state).toBe('paused');
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x: app.x + 2, y: app.y + app.height - 2, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    expect((await snapshot()).state).toBe('paused');
    await tapControl(page.getByRole('button', { name: 'Resume', exact: true }));
    await expect(page.locator('#overlay')).toBeHidden();
    expect((await snapshot()).state).toBe('playing');
    await page.evaluate(() => window.dispatchEvent(new Event('blur')));
    expect((await snapshot()).state).toBe('paused');
  } finally {
    await session.detach();
  }
});

test('a HUD pill tap is not treated as background focus handling', async ({
  page,
  browserName,
}) => {
  test.skip(
    browserName !== 'chromium',
    'Native touch delivery uses Chromium CDP; not iPhone certification.',
  );
  await page.setViewportSize({ width: 900, height: 440 });
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'maxTouchPoints', { configurable: true, value: 2 });
  });
  await page.goto('/');
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.evaluate(() => {
    window.addEventListener('pointerdown', (event) => {
      const target = event.target;
      document.body.dataset.pointerDown = JSON.stringify({
        target: target instanceof Element ? `${target.tagName}#${target.id}` : 'non-element',
        inHudPill: target instanceof Element && target.closest('#hudP1') !== null,
        prevented: event.defaultPrevented,
      });
    });
  });
  const snapshot = () =>
    page.evaluate(() => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) throw new Error('Missing test bridge');
      return bridge.snapshot();
    });
  const before = await snapshot();

  const session = await page.context().newCDPSession(page);
  await session.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 2 });
  async function tap(x: number, y: number): Promise<void> {
    await session.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: [{ x, y, id: 1 }],
    });
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  async function lastPointerDown(): Promise<{
    target: string;
    inHudPill: boolean;
    prevented: boolean;
  }> {
    return page.evaluate(() => {
      const raw = document.body.dataset.pointerDown;
      if (raw === undefined) throw new Error('No pointerdown observed');
      return JSON.parse(raw) as { target: string; inHudPill: boolean; prevented: boolean };
    });
  }
  try {
    const pill = await page.locator('#hudP1').boundingBox();
    if (pill === null) throw new Error('Missing HUD pill');
    await tap(pill.x + pill.width / 2, pill.y + pill.height / 2);
    const pillEvent = await lastPointerDown();
    expect(pillEvent.inHudPill, `Expected a #hudP1 descendant, got ${pillEvent.target}`).toBe(true);
    expect(pillEvent.prevented, 'HUD pill must not be handled as background').toBe(false);
    const after = await snapshot();
    expect(after.state).toBe('playing');
    expect(after.players[0]?.x).toBe(before.players[0]?.x);
    expect(after.players[0]?.y).toBe(before.players[0]?.y);
    expect(after.players[0]?.angle).toBe(before.players[0]?.angle);
    expect(after.shots).toBe(before.shots);

    const app = await page.locator('#app').boundingBox();
    if (app === null) throw new Error('Missing app');
    await tap(app.x + 2, app.y + app.height - 2);
    const backgroundEvent = await lastPointerDown();
    expect(backgroundEvent.prevented, 'background tap keeps game focus').toBe(true);
    await expect(page.locator('#stage')).toBeFocused();
  } finally {
    await session.detach();
  }
});
