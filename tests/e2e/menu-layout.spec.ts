import { expect, test } from '@playwright/test';
import type { Page } from '@playwright/test';

import type { ScenarioName, ScenarioOptions } from '../../src/test-bridge';

const desktopViewports = [
  { width: 1920, height: 1080 },
  { width: 1280, height: 720 },
  { width: 1024, height: 768 },
  { width: 844, height: 390 },
  { width: 667, height: 375 },
];

const touchViewports = [
  { width: 844, height: 390 },
  { width: 667, height: 375 },
];

const states = [
  { name: 'title', scenario: 'menu', options: {}, surface: 'dialog' },
  { name: 'levels', scenario: 'level-select', options: {}, surface: 'dialog' },
  {
    name: 'horde-levels',
    scenario: 'level-select',
    options: { mode: 'coop', runKind: 'horde' },
    surface: 'dialog',
  },
  { name: 'tanks', scenario: 'tanks', options: {}, surface: 'dialog' },
  {
    name: 'tanks-restart-confirm',
    scenario: 'tanks-restart-confirm',
    options: {},
    surface: 'dialog',
  },
  { name: 'options', scenario: 'options', options: {}, surface: 'dialog' },
  { name: 'controls', scenario: 'controls', options: {}, surface: 'dialog' },
  { name: 'pause', scenario: 'paused', options: {}, surface: 'dialog' },
  { name: 'cleared', scenario: 'cleared', options: {}, surface: 'dialog' },
  { name: 'defeat', scenario: 'defeat', options: {}, surface: 'review' },
  { name: 'horde-defeat', scenario: 'horde-defeat', options: {}, surface: 'review' },
  { name: 'completed', scenario: 'completed', options: {}, surface: 'dialog' },
  { name: 'error', scenario: 'error', options: {}, surface: 'dialog' },
] as const satisfies readonly {
  name: string;
  scenario: ScenarioName;
  options: ScenarioOptions;
  surface: 'dialog' | 'review';
}[];

async function showState(
  page: Page,
  scenario: ScenarioName,
  options: ScenarioOptions = {},
  surface: 'dialog' | 'review' = 'dialog',
): Promise<void> {
  await page.evaluate(
    ({ name, settings }) => {
      const bridge = window.__TOYBOX_TEST__;
      if (bridge === undefined) {
        throw new Error('Test bridge missing');
      }
      bridge.loadScenario(name, settings);
    },
    { name: scenario, settings: options },
  );
  if (scenario === 'defeat' || scenario === 'horde-defeat') {
    await expect(page.getByTestId('defeat-review')).toBeVisible();
    if (surface === 'dialog') {
      await page.getByTestId('defeat-details').click();
    }
  }
  if (surface === 'review') {
    await expect(page.getByTestId('defeat-review')).toBeVisible();
    await expect(page.locator('#overlay')).toBeHidden();
  } else {
    await expect(page.locator('#overlay')).toBeVisible();
    await expect(page.locator('#dialog')).toBeVisible();
  }
  await settle(page);
}

async function settle(page: Page): Promise<void> {
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => {
        requestAnimationFrame(() => {
          resolve();
        });
      });
    });
  });
}

async function expectNoScroll(page: Page): Promise<void> {
  const layout = await page.evaluate(() => {
    const scroll = document.scrollingElement;
    const dialogs = [...document.querySelectorAll<HTMLElement>('.dialog, #defeatReview')]
      .filter((dialog) => dialog.getClientRects().length > 0)
      .map((dialog) => {
        const rect = dialog.getBoundingClientRect();
        return {
          scrollHeight: dialog.scrollHeight,
          clientHeight: dialog.clientHeight,
          scrollWidth: dialog.scrollWidth,
          clientWidth: dialog.clientWidth,
          rect: { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
        };
      });
    const scrollers = [
      ...document.querySelectorAll<HTMLElement>(
        '.dialog .dialog__content, .dialog .buttons, .dialog .tanks-select__scroll, .dialog .llist',
      ),
    ].map((element) => ({
      className: element.className,
      scrollWidth: element.scrollWidth,
      clientWidth: element.clientWidth,
    }));
    return {
      scrollHeight: scroll?.scrollHeight ?? 0,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
      dialogs,
      scrollers,
    };
  });

  expect(layout.scrollHeight, 'page scroll height').toBeLessThanOrEqual(layout.innerHeight);
  expect(layout.dialogs.length, 'dialog count').toBeGreaterThan(0);
  for (const [index, dialog] of layout.dialogs.entries()) {
    expect(dialog.scrollHeight, `dialog ${String(index)} scroll height`).toBeLessThanOrEqual(
      dialog.clientHeight,
    );
    expect(dialog.scrollWidth, `dialog ${String(index)} scroll width`).toBeLessThanOrEqual(
      dialog.clientWidth,
    );
    expect(dialog.rect.top, `dialog ${String(index)} top`).toBeGreaterThanOrEqual(0);
    expect(dialog.rect.left, `dialog ${String(index)} left`).toBeGreaterThanOrEqual(0);
    expect(dialog.rect.bottom, `dialog ${String(index)} bottom`).toBeLessThanOrEqual(
      layout.innerHeight,
    );
    expect(dialog.rect.right, `dialog ${String(index)} right`).toBeLessThanOrEqual(
      layout.innerWidth,
    );
  }
  for (const scroller of layout.scrollers) {
    expect(scroller.scrollWidth, `${scroller.className} scroll width`).toBeLessThanOrEqual(
      scroller.clientWidth,
    );
  }
}

for (const viewport of desktopViewports) {
  test.describe(`${String(viewport.width)}x${String(viewport.height)} desktop menus`, () => {
    for (const state of states) {
      test(`${state.name} fits without scrolling`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto('/');
        await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
        await showState(page, state.scenario, state.options, state.surface);
        await expectNoScroll(page);
      });
    }
  });
}

for (const viewport of touchViewports) {
  test.describe(`${String(viewport.width)}x${String(viewport.height)} touch menus`, () => {
    test.use({ viewport });

    test.beforeEach(async ({ page }) => {
      await page.addInitScript(() => {
        Object.defineProperty(navigator, 'maxTouchPoints', { value: 2, configurable: true });
      });
    });

    for (const state of states) {
      test(`${state.name} fits without scrolling`, async ({ page }) => {
        await page.goto('/');
        await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
        await expect(page.locator('#app')).toHaveClass(/compact/);
        await showState(page, state.scenario, state.options, state.surface);
        await expectNoScroll(page);
      });
    }
  });
}

test('all app UI text uses normal case instead of forced uppercase', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await expect(page.locator('#overlay')).toBeVisible();
  const casing = await page.evaluate(() => ({
    transforms: ['#app', '#hud', '#overlay', '#dialog', '#toast'].map(
      (selector) =>
        getComputedStyle(document.querySelector(selector) ?? document.body).textTransform,
    ),
    buttons: [...document.querySelectorAll('button')].map((button) => button.textContent),
  }));
  expect(casing.transforms).toEqual(['none', 'none', 'none', 'none', 'none']);
  expect(casing.buttons).toEqual(
    expect.arrayContaining(['Solo', 'Co-op 2 players', 'Horde Solo', 'Horde Co-op', 'Options']),
  );
  await expect(page.getByRole('heading', { name: 'Toybox Tanks', exact: true })).toBeVisible();
});

async function backMetrics(page: Page): Promise<{
  readonly isLastButton: boolean;
  readonly gapFromDialogBottom: number;
  readonly bottom: number;
  readonly viewportHeight: number;
}> {
  return page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>('#dialog');
    const back = document.querySelector<HTMLElement>(
      '#dialog [data-action="back"], #dialog [data-action="back-modes"], #dialog [data-action="tanks-back"]',
    );
    if (dialog === null || back === null) {
      throw new Error('Menu Back control missing');
    }
    const buttons = [...dialog.querySelectorAll<HTMLElement>('button')];
    const dialogRect = dialog.getBoundingClientRect();
    const backRect = back.getBoundingClientRect();
    return {
      isLastButton: buttons[buttons.length - 1] === back,
      gapFromDialogBottom: dialogRect.bottom - backRect.bottom,
      bottom: backRect.bottom,
      viewportHeight: window.innerHeight,
    };
  });
}

test('options rows stack vertically, scroll without horizontal overflow, and keep Back at the bottom', async ({
  page,
}) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await showState(page, 'options');
  const layout = await page.evaluate(() => {
    const rows = [...document.querySelectorAll<HTMLElement>('.dialog .option-row')];
    const content = document.querySelector<HTMLElement>('.dialog .dialog__content');
    const dialog = document.querySelector<HTMLElement>('#dialog');
    if (content === null || dialog === null) {
      throw new Error('Options layout missing');
    }
    return {
      rows: rows.map((row) => {
        const rect = row.getBoundingClientRect();
        return { left: rect.left, top: rect.top, bottom: rect.bottom, right: rect.right };
      }),
      contentWidth: content.clientWidth,
      contentScrollWidth: content.scrollWidth,
      dialogWidth: dialog.clientWidth,
      dialogScrollWidth: dialog.scrollWidth,
    };
  });
  expect(layout.rows.length).toBeGreaterThanOrEqual(3);
  for (let index = 1; index < layout.rows.length; index += 1) {
    const previous = layout.rows[index - 1];
    const current = layout.rows[index];
    if (previous === undefined || current === undefined) continue;
    expect(current.top).toBeGreaterThan(previous.bottom - 1);
    expect(current.left).toBeCloseTo(previous.left, 0);
  }
  expect(layout.contentScrollWidth).toBeLessThanOrEqual(layout.contentWidth);
  expect(layout.dialogScrollWidth).toBeLessThanOrEqual(layout.dialogWidth);

  await page.setViewportSize({ width: 640, height: 220 });
  await settle(page);
  const compact = await page.evaluate(() => {
    const content = document.querySelector<HTMLElement>('.dialog .dialog__content');
    const dialog = document.querySelector<HTMLElement>('#dialog');
    const back = document.querySelector<HTMLElement>('#dialog [data-action="back"]');
    if (content === null || dialog === null || back === null) {
      throw new Error('Options layout missing');
    }
    const rect = back.getBoundingClientRect();
    return {
      contentScrollHeight: content.scrollHeight,
      contentClientHeight: content.clientHeight,
      contentScrollWidth: content.scrollWidth,
      contentClientWidth: content.clientWidth,
      dialogScrollHeight: dialog.scrollHeight,
      dialogClientHeight: dialog.clientHeight,
      backBottom: rect.bottom,
      viewportHeight: window.innerHeight,
    };
  });
  expect(compact.contentScrollHeight).toBeGreaterThan(compact.contentClientHeight);
  expect(compact.contentScrollWidth).toBeLessThanOrEqual(compact.contentClientWidth);
  expect(compact.dialogScrollHeight).toBeLessThanOrEqual(compact.dialogClientHeight);
  expect(compact.backBottom).toBeLessThanOrEqual(compact.viewportHeight);
});

test('Back sits at the bottom of the options, room picker, and Tanks pages', async ({ page }) => {
  await page.setViewportSize({ width: 1024, height: 600 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);

  await showState(page, 'options');
  let metrics = await backMetrics(page);
  expect(metrics.isLastButton).toBe(true);
  expect(metrics.gapFromDialogBottom).toBeGreaterThanOrEqual(0);
  expect(metrics.gapFromDialogBottom).toBeLessThanOrEqual(40);
  expect(metrics.bottom).toBeLessThanOrEqual(metrics.viewportHeight);

  await page.getByRole('button', { name: 'Back', exact: true }).click();
  await page.getByRole('button', { name: 'Co-op 2 players', exact: true }).click();
  await expect(page.locator('#dialog')).toHaveClass(/level-select/);
  await settle(page);
  metrics = await backMetrics(page);
  expect(metrics.isLastButton).toBe(true);
  expect(metrics.gapFromDialogBottom).toBeGreaterThanOrEqual(0);
  expect(metrics.gapFromDialogBottom).toBeLessThanOrEqual(40);
  expect(metrics.bottom).toBeLessThanOrEqual(metrics.viewportHeight);

  await page.getByRole('button', { name: 'Loadout: Striker · Striker', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Choose tanks', exact: true })).toBeVisible();
  metrics = await backMetrics(page);
  expect(metrics.isLastButton).toBe(true);
  expect(metrics.gapFromDialogBottom).toBeGreaterThanOrEqual(0);
  expect(metrics.gapFromDialogBottom).toBeLessThanOrEqual(40);
  expect(metrics.bottom).toBeLessThanOrEqual(metrics.viewportHeight);
});

test('horde defeat review shows core stats before opening the summary', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await showState(page, 'horde-defeat', {}, 'review');
  const review = page.getByTestId('defeat-review');
  await expect(review).toContainText('Horde run over');
  await expect(review).toContainText('Wave 4 reached · 8 eliminations · 01:05');
  await expect(review).toContainText('New session best');
  await expect(page.getByRole('button', { name: 'Retry (R)', exact: true })).toBeFocused();
  await page.getByTestId('defeat-details').click();
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Horde run over', exact: true })).toBeVisible();
  await settle(page);
  const layout = await page.evaluate(() => {
    const dialog = document.querySelector<HTMLElement>('#dialog');
    const title = document.querySelector<HTMLElement>('#dialogTitle');
    const content = document.querySelector<HTMLElement>('.dialog__content');
    const summary = document.querySelector<HTMLElement>('.horde-summary');
    const buttons = [...document.querySelectorAll<HTMLElement>('.dialog .buttons > button')];
    if (dialog === null || title === null || content === null || summary === null) {
      throw new Error('Horde summary layout missing');
    }
    const contentRect = content.getBoundingClientRect();
    const titleRect = title.getBoundingClientRect();
    const summaryRect = summary.getBoundingClientRect();
    return {
      flexDirection: getComputedStyle(dialog).flexDirection,
      titleBottom: titleRect.bottom,
      contentTop: contentRect.top,
      contentBottom: contentRect.bottom,
      summaryTop: summaryRect.top,
      buttons: buttons.map((button) => {
        const rect = button.getBoundingClientRect();
        return { top: rect.top, bottom: rect.bottom };
      }),
      contentScrollWidth: content.scrollWidth,
      contentClientWidth: content.clientWidth,
      dialogScrollWidth: dialog.scrollWidth,
      dialogClientWidth: dialog.clientWidth,
    };
  });
  expect(layout.flexDirection).toBe('column');
  expect(layout.contentTop).toBeGreaterThanOrEqual(layout.titleBottom - 1);
  expect(layout.summaryTop).toBeGreaterThanOrEqual(layout.contentTop - 1);
  expect(layout.buttons).toHaveLength(4);
  for (let index = 1; index < layout.buttons.length; index += 1) {
    const previous = layout.buttons[index - 1];
    const current = layout.buttons[index];
    if (previous === undefined || current === undefined) continue;
    expect(current.top).toBeGreaterThan(previous.bottom - 1);
  }
  expect(layout.buttons[0]?.top ?? 0).toBeGreaterThanOrEqual(layout.contentBottom - 1);
  expect(layout.contentScrollWidth).toBeLessThanOrEqual(layout.contentClientWidth);
  expect(layout.dialogScrollWidth).toBeLessThanOrEqual(layout.dialogClientWidth);

  await page.setViewportSize({ width: 667, height: 375 });
  await settle(page);
  const narrow = await page.evaluate(() => {
    const content = document.querySelector<HTMLElement>('.dialog__content');
    const dialog = document.querySelector<HTMLElement>('#dialog');
    if (content === null || dialog === null) {
      throw new Error('Horde summary layout missing');
    }
    return {
      contentScrollHeight: content.scrollHeight,
      contentClientHeight: content.clientHeight,
      contentScrollWidth: content.scrollWidth,
      contentClientWidth: content.clientWidth,
      dialogScrollHeight: dialog.scrollHeight,
      dialogClientHeight: dialog.clientHeight,
    };
  });
  expect(narrow.contentScrollHeight).toBeGreaterThan(narrow.contentClientHeight);
  expect(narrow.contentScrollWidth).toBeLessThanOrEqual(narrow.contentClientWidth);
  expect(narrow.dialogScrollHeight).toBeLessThanOrEqual(narrow.dialogClientHeight);
});

test('defeat review freezes the arena and opens options only on request', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 720 });
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await showState(page, 'defeat', {}, 'review');
  const review = page.getByTestId('defeat-review');
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#game')).toBeVisible();
  await expect(review).toContainText('A tiny setback');
  await expect(review).toContainText('Both tanks are disabled.');
  await expect(review).toContainText('Field frozen for review.');
  await expect(page.getByRole('button', { name: 'Retry (R)', exact: true })).toBeFocused();

  const geometry = await page.evaluate(() => {
    const stage = document.querySelector<HTMLElement>('#stage');
    const panel = document.querySelector<HTMLElement>('#defeatReview');
    if (stage === null || panel === null) throw new Error('Defeat review layout missing');
    const stageRect = stage.getBoundingClientRect();
    const panelRect = panel.getBoundingClientRect();
    return {
      stageHeight: stageRect.height,
      panelHeight: panelRect.height,
      panelBottom: panelRect.bottom,
      stageBottom: stageRect.bottom,
    };
  });
  expect(geometry.panelHeight).toBeLessThan(geometry.stageHeight / 2);
  expect(geometry.panelBottom).toBeLessThanOrEqual(geometry.stageBottom + 1);

  const frozen = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
  await page.waitForTimeout(150);
  expect(await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot())).toEqual(frozen);

  await page.getByTestId('defeat-details').click();
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'A tiny setback', exact: true })).toBeVisible();
  const detailsDialog = page.getByTestId('dialog');
  await expect(detailsDialog.getByRole('button', { name: 'Tanks', exact: true })).toBeVisible();
  await expect(
    detailsDialog.getByRole('button', { name: 'Choose room', exact: true }),
  ).toBeVisible();
  await expect(detailsDialog.getByRole('button', { name: 'Menu', exact: true })).toBeVisible();
});

test('Retry from the defeat review restarts the frozen room', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await showState(page, 'defeat', {}, 'review');
  await expect(page.getByRole('button', { name: 'Retry (R)', exact: true })).toBeFocused();
  await page.keyboard.press('r');
  await expect(page.getByTestId('defeat-review')).toBeHidden();
  await expect(page.locator('#overlay')).toBeHidden();
  const restarted = await page.evaluate(() => window.__TOYBOX_TEST__?.snapshot());
  expect(restarted?.state).toBe('playing');
  expect(restarted?.ticks).toBe(0);
  expect(restarted?.room).toBe(0);
});

for (const viewport of [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
]) {
  test(`paused picker and confirmation fit at ${String(viewport.width)}x${String(viewport.height)}`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
    await showState(page, 'paused');
    await expectNoScroll(page);

    await page.getByRole('button', { name: 'Choose room', exact: true }).click();
    await expect(page.locator('#dialog')).toHaveClass(/level-select/);
    await settle(page);
    await expectNoScroll(page);

    await page.getByRole('button', { name: /Roll out!/ }).click();
    await expect(page.getByRole('heading', { name: 'Restart room?', exact: true })).toBeVisible();
    await settle(page);
    await expectNoScroll(page);
  });
}

for (const viewport of [
  { width: 667, height: 375 },
  { width: 844, height: 390 },
  { width: 1280, height: 720 },
]) {
  for (const touch of [false, true]) {
    test(`pause with Exit Fullscreen fits at ${String(viewport.width)}x${String(viewport.height)} touch=${String(touch)}`, async ({
      page,
    }) => {
      await page.setViewportSize(viewport);
      await page.addInitScript((hasTouch: boolean) => {
        Object.defineProperty(document, 'fullscreenEnabled', { configurable: true, value: false });
        delete (HTMLElement.prototype as unknown as Record<string, unknown>).requestFullscreen;
        Object.defineProperty(navigator, 'maxTouchPoints', {
          value: hasTouch ? 2 : 0,
          configurable: true,
        });
      }, touch);
      await page.goto('/');
      await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
      await showState(page, 'paused');
      await page.locator('#fullscreenBtn').click();
      await expect(page.locator('#app')).toHaveClass(/immersive/);
      await expect(
        page.getByRole('button', { name: 'Exit Fullscreen', exact: true }),
      ).toBeVisible();
      await settle(page);
      await expectNoScroll(page);
    });
  }
}
