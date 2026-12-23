import { expect, test } from '@playwright/test';

import { MAPS } from '../../src/sim/maps';

function stageLabel(room: number): string {
  return String(room + 1).padStart(2, '0');
}

test('every campaign room can be selected and launched by keyboard', async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Co-op 2 players', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);

  for (let room = 0; room < MAPS.length; room += 1) {
    if (room > 0) {
      await page.keyboard.press('ArrowDown');
    }
    const selected = page.locator('.lrow--selected');
    await expect(selected).toHaveAttribute('data-room', String(room));
    await expect(selected).toBeInViewport();
    await expect(selected).toHaveAccessibleName(new RegExp(`^Room ${stageLabel(room)}:`));
    await expect(page.locator('#levelCounter')).toHaveText(
      `${String(room + 1)} / ${String(MAPS.length)}`,
    );

    await page.keyboard.press('Enter');
    await expect(page.getByRole('button', { name: /Roll out!/ })).toBeFocused();
    await page.keyboard.press('Enter');
    if (room > 0) {
      await expect(page.getByRole('heading', { name: 'Switch rooms?', exact: true })).toBeVisible();
      await expect(page.getByRole('button', { name: 'Cancel', exact: true })).toBeFocused();
      await page.keyboard.press('ArrowDown');
      await expect(page.getByRole('button', { name: 'Switch room', exact: true })).toBeFocused();
      await page.keyboard.press('Enter');
    }
    await expect(page.locator('#overlay')).toBeHidden();
    await expect(page.locator('#roomName')).toHaveText(MAPS[room]?.name ?? '');
    await expect(page.locator('#roomInfo')).toContainText(
      `Room ${String(room + 1)} / ${String(MAPS.length)}`,
    );

    if (room < MAPS.length - 1) {
      await page.keyboard.press('Escape');
      await expect(page.locator('#dialogTitle')).toContainText('Pause');
      await page.getByRole('button', { name: 'Choose room', exact: true }).click();
      await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    }
  }
});

test.describe('touch level select', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

  test('scrolling and tap launch reach every room', async ({ page }) => {
    // 19 real launches; pauses immediately so the solo tank cannot be defeated
    // while the suite is running under full parallel load.
    test.setTimeout(180_000);
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

    await page.getByRole('button', { name: 'Solo', exact: true }).tap();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);

    const counter = page.locator('#levelCounter');
    const selected = page.locator('.lrow--selected');
    const list = page.locator('#levelList');
    expect(await list.evaluate((el) => el.scrollHeight > el.clientHeight)).toBe(true);
    await expect(page.getByRole('button', { name: 'Next rooms' })).toHaveCount(0);

    for (let room = 0; room < MAPS.length; room += 1) {
      const row = page.getByRole('button', { name: new RegExp(`^Room ${stageLabel(room)}:`) });
      await row.scrollIntoViewIfNeeded();
      await expect(row).toBeInViewport();
      await row.tap();
      await expect(selected).toHaveAttribute('data-room', String(room));
      await expect(counter).toHaveText(`${String(room + 1)} / ${String(MAPS.length)}`);

      await page.getByRole('button', { name: /Roll out!/ }).tap();
      if (room > 0) {
        await expect(
          page.getByRole('heading', { name: 'Switch rooms?', exact: true }),
        ).toBeVisible();
        await page.getByRole('button', { name: 'Switch room', exact: true }).tap();
      }
      await expect(page.locator('#overlay')).toBeHidden();
      await page.locator('#pauseBtn').tap();
      await expect(page.locator('#dialogTitle')).toContainText('Pause');
      await expect(page.locator('#roomName')).toHaveText(MAPS[room]?.name ?? '');
      await expect(page.locator('#roomInfo')).toContainText(
        `Room ${String(room + 1)} / ${String(MAPS.length)}`,
      );

      if (room < MAPS.length - 1) {
        await page.getByRole('button', { name: 'Choose room', exact: true }).tap();
        await expect(page.locator('#dialog')).toHaveClass(/level-select/);
      }
    }
  });
});

test.describe('touch level select (small viewport)', () => {
  test.use({ hasTouch: true, viewport: { width: 667, height: 375 } });

  test('scrolling reaches the endpoints and selection stays explicit', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

    await page.getByRole('button', { name: 'Solo', exact: true }).tap();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);

    const selected = page.locator('.lrow--selected');
    const list = page.locator('#levelList');
    await expect(selected).toHaveAttribute('data-room', '0');
    await list.evaluate((el) => {
      el.scrollTop = el.scrollHeight;
    });
    await expect(selected).toHaveAttribute('data-room', '0');
    const lastRoom = MAPS.length - 1;
    const lastRow = page.getByRole('button', {
      name: new RegExp(`^Room ${stageLabel(lastRoom)}:`),
    });
    await expect(lastRow).toBeInViewport();
    await lastRow.tap();
    await expect(selected).toHaveAttribute('data-room', String(lastRoom));

    const firstRow = page.getByRole('button', { name: new RegExp(`^Room ${stageLabel(0)}:`) });
    await firstRow.scrollIntoViewIfNeeded();
    await firstRow.tap();
    await expect(selected).toHaveAttribute('data-room', '0');
    await expect(page.locator('#levelCounter')).toHaveText(`1 / ${String(MAPS.length)}`);
  });

  test('options back and room picker row to rollout are actionable at 667x375', async ({
    page,
  }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

    // Options -> Back (real tap/click actionability, not just geometry).
    const options = page.getByRole('button', { name: 'Options', exact: true });
    await expect(options).toBeVisible();
    await options.tap();
    await expect(page.locator('#dialogTitle')).toContainText('Options');
    const back = page.getByRole('button', { name: 'Back', exact: true });
    await expect(back).toBeVisible();
    await expect(back).toBeInViewport();
    const backBox = await back.boundingBox();
    expect(backBox).not.toBeNull();
    await back.tap();
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');

    // Room picker -> scroll a row into view -> Roll out.
    await page.getByRole('button', { name: 'Solo', exact: true }).tap();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    const row = page.getByRole('button', { name: new RegExp(`^Room ${stageLabel(1)}:`) });
    await row.scrollIntoViewIfNeeded();
    await expect(row).toBeInViewport();
    await row.tap();
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', '1');

    const rollOut = page.getByRole('button', { name: /Roll out!/ });
    await expect(rollOut).toBeVisible();
    await expect(rollOut).toBeInViewport();
    const rollOutBox = await rollOut.boundingBox();
    expect(rollOutBox).not.toBeNull();
    await rollOut.tap();
    await expect(page.locator('#overlay')).toBeHidden();
  });
});
