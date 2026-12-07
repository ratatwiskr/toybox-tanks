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
    await expect(selected).toBeVisible();
    await expect(selected).toHaveAccessibleName(new RegExp(`^Stage ${stageLabel(room)}:`));
    await expect(page.locator('#levelCounter')).toHaveText(
      `${String(room + 1)} / ${String(MAPS.length)}`,
    );

    await page.keyboard.press('Enter');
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

  test('paging and tap launch reach every room', async ({ page }) => {
    // 19 real launches; pauses immediately so the solo tank cannot be defeated
    // while the suite is running under full parallel load.
    test.setTimeout(180_000);
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

    await page.getByRole('button', { name: 'Solo', exact: true }).tap();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);

    const previous = page.getByRole('button', { name: 'Previous rooms' });
    const next = page.getByRole('button', { name: 'Next rooms' });
    const counter = page.locator('#levelCounter');
    await expect(previous).toBeDisabled();
    await expect(next).toBeEnabled();

    while (await next.isEnabled()) {
      await next.tap();
    }
    await expect(page.locator('.lrow--selected')).toHaveAttribute(
      'data-room',
      String(MAPS.length - 1),
    );
    await expect(counter).toHaveText(`${String(MAPS.length)} / ${String(MAPS.length)}`);
    await expect(previous).toBeEnabled();

    while (await previous.isEnabled()) {
      await previous.tap();
    }
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', '0');
    await expect(counter).toHaveText(`1 / ${String(MAPS.length)}`);

    for (let room = 0; room < MAPS.length; room += 1) {
      const row = page.getByRole('button', { name: new RegExp(`^Stage ${stageLabel(room)}:`) });
      await expect(row).toBeVisible();
      await row.tap();
      await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', String(room));
      await expect(counter).toHaveText(`${String(room + 1)} / ${String(MAPS.length)}`);

      await page.getByRole('button', { name: /Roll out!/ }).tap();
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
