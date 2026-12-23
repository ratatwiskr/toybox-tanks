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
  { name: 'title', scenario: 'menu', options: {} },
  { name: 'levels', scenario: 'level-select', options: {} },
  { name: 'horde-levels', scenario: 'level-select', options: { mode: 'coop', runKind: 'horde' } },
  { name: 'tanks', scenario: 'tanks', options: {} },
  { name: 'tanks-restart-confirm', scenario: 'tanks-restart-confirm', options: {} },
  { name: 'options', scenario: 'options', options: {} },
  { name: 'pause', scenario: 'paused', options: {} },
  { name: 'cleared', scenario: 'cleared', options: {} },
  { name: 'defeat', scenario: 'defeat', options: {} },
  { name: 'horde-defeat', scenario: 'horde-defeat', options: {} },
  { name: 'completed', scenario: 'completed', options: {} },
  { name: 'error', scenario: 'error', options: {} },
] as const satisfies readonly {
  name: string;
  scenario: ScenarioName;
  options: ScenarioOptions;
}[];

async function showState(
  page: Page,
  scenario: ScenarioName,
  options: ScenarioOptions = {},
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
  await expect(page.locator('#overlay')).toBeVisible();
  await expect(page.locator('#dialog')).toBeVisible();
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
    const dialogs = [...document.querySelectorAll<HTMLElement>('.dialog')].map((dialog) => {
      const rect = dialog.getBoundingClientRect();
      return {
        scrollHeight: dialog.scrollHeight,
        clientHeight: dialog.clientHeight,
        rect: { top: rect.top, right: rect.right, bottom: rect.bottom, left: rect.left },
      };
    });
    return {
      scrollHeight: scroll?.scrollHeight ?? 0,
      innerHeight: window.innerHeight,
      innerWidth: window.innerWidth,
      dialogs,
    };
  });

  expect(layout.scrollHeight, 'page scroll height').toBeLessThanOrEqual(layout.innerHeight);
  expect(layout.dialogs.length, 'dialog count').toBeGreaterThan(0);
  for (const [index, dialog] of layout.dialogs.entries()) {
    expect(dialog.scrollHeight, `dialog ${String(index)} scroll height`).toBeLessThanOrEqual(
      dialog.clientHeight,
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
}

for (const viewport of desktopViewports) {
  test.describe(`${String(viewport.width)}x${String(viewport.height)} desktop menus`, () => {
    for (const state of states) {
      test(`${state.name} fits without scrolling`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.goto('/');
        await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
        await showState(page, state.scenario, state.options);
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
        await showState(page, state.scenario, state.options);
        await expectNoScroll(page);
      });
    }
  });
}

test('all app UI text is uppercase', async ({ page }) => {
  await page.goto('/');
  await page.waitForFunction(() => window.__TOYBOX_TEST__ !== undefined);
  await expect(page.locator('#overlay')).toBeVisible();
  const transforms = await page.evaluate(() =>
    ['#app', '#hud', '#overlay', '#dialog', '#toast'].map(
      (selector) =>
        getComputedStyle(document.querySelector(selector) ?? document.body).textTransform,
    ),
  );
  expect(transforms).toEqual(['uppercase', 'uppercase', 'uppercase', 'uppercase', 'uppercase']);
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
