import { expect, test } from '@playwright/test';

import { MAPS } from '../../src/sim/maps';

function stageLabel(room: number): string {
  return String(room + 1).padStart(2, '0');
}

test('keyboard reaches and launches a scrolled campaign room', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

  await page.keyboard.press('ArrowDown');
  await expect(page.getByRole('button', { name: 'Co-op 2 players', exact: true })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);

  const lastRoom = MAPS.length - 1;
  for (let room = 1; room <= lastRoom; room += 1) {
    await page.keyboard.press('ArrowDown');
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', String(room));
  }
  const selected = page.locator('.lrow--selected');
  await expect(selected).toHaveAttribute('data-room', String(lastRoom));
  await expect(selected).toBeInViewport();
  await expect(selected).toHaveAccessibleName(new RegExp(`^Room ${stageLabel(lastRoom)}:`));
  await expect(page.locator('#levelCounter')).toHaveText(
    `${String(MAPS.length)} / ${String(MAPS.length)}`,
  );

  await page.keyboard.press('Enter');
  await expect(page.getByRole('button', { name: /Roll out!/ })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#roomName')).toHaveText(MAPS[lastRoom]?.name ?? '');
  await expect(page.locator('#roomInfo')).toContainText(
    `Room ${String(MAPS.length)} / ${String(MAPS.length)}`,
  );
});

test.describe('touch level select', () => {
  test.use({ hasTouch: true, viewport: { width: 844, height: 390 } });

  test('scrolling and tap launch reach a scrolled campaign room', async ({ page }) => {
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

    await page.getByRole('button', { name: 'Solo', exact: true }).tap();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);

    const lastRoom = MAPS.length - 1;
    const row = page.getByRole('button', { name: new RegExp(`^Room ${stageLabel(lastRoom)}:`) });
    await row.scrollIntoViewIfNeeded();
    await expect(row).toBeInViewport();
    await row.tap();
    await expect(page.locator('.lrow--selected')).toHaveAttribute('data-room', String(lastRoom));
    await expect(page.locator('#levelCounter')).toHaveText(
      `${String(MAPS.length)} / ${String(MAPS.length)}`,
    );

    await page.getByRole('button', { name: /Roll out!/ }).tap();
    await expect(page.locator('#overlay')).toBeHidden();
    await page.locator('#pauseBtn').tap();
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
    await expect(page.locator('#roomName')).toHaveText(MAPS[lastRoom]?.name ?? '');
    await expect(page.locator('#roomInfo')).toContainText(
      `Room ${String(MAPS.length)} / ${String(MAPS.length)}`,
    );
  });
});
