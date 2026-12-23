import { expect, test, type Page } from '@playwright/test';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const url = pathToFileURL(resolve('dist-context/index.html')).href;

const fsEl = (page: Page) => page.evaluate(() => document.fullscreenElement?.id ?? null);

const reviewToggleReachable = (page: Page) =>
  page.evaluate(() => {
    const t = document.querySelector('#agent-review-toggle');
    if (!(t instanceof HTMLElement)) {
      return { ok: false, reason: 'missing', rect: null, hit: null, parent: null };
    }
    const r = t.getBoundingClientRect();
    const hit = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
    return {
      ok: hit === t || t.contains(hit),
      rect: {
        x: Math.round(r.x),
        y: Math.round(r.y),
        w: Math.round(r.width),
        h: Math.round(r.height),
      },
      hit: hit
        ? hit.id
          ? `#${hit.id}`
          : `${hit.tagName.toLowerCase()}${hit.className ? `.${hit.className.slice(0, 30)}` : ''}`
        : null,
      parent: t.parentElement?.id
        ? `#${t.parentElement.id}`
        : (t.parentElement?.tagName.toLowerCase() ?? null),
    };
  });

const optionsGeometry = (page: Page) =>
  page.evaluate(() => {
    const d = document.querySelector('#overlay .dialog');
    if (!(d instanceof HTMLElement)) return null;
    const dr = d.getBoundingClientRect();
    const children = [...document.querySelectorAll('#overlay .option-row > *')].map((e) => {
      const r = e.getBoundingClientRect();
      const cs = getComputedStyle(e);
      return {
        tag:
          e.tagName.toLowerCase() +
          (e.id ? `#${e.id}` : '') +
          (e.getAttribute('data-action') ? `[data-action=${e.getAttribute('data-action')}]` : ''),
        right: Math.round(r.right),
        left: Math.round(r.left),
        width: Math.round(r.width),
        over: Math.round(r.right - dr.right),
        minWidth: cs.minWidth,
        maxWidth: cs.maxWidth,
        flex: cs.flex,
      };
    });
    return {
      w: Math.round(dr.width),
      x: Math.round(dr.x),
      y: Math.round(dr.y),
      scrollOverflow: d.scrollWidth - d.clientWidth,
      overflowing: children.filter((x) => x.over > 0),
      children,
    };
  });

async function openOptionsFromMenu(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#dialogTitle')).toContainText('Options');
}

async function openOptionsFromPause(page: Page): Promise<void> {
  await page.goto(url);
  await page.getByRole('button', { name: 'Solo', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialogTitle')).toContainText('Pause');
  await page.getByRole('button', { name: 'Options', exact: true }).click();
  await expect(page.locator('#dialogTitle')).toContainText('Options');
}

async function backToOrigin(page: Page, origin: 'menu' | 'pause'): Promise<void> {
  await page.getByRole('button', { name: 'Back', exact: true }).click();
  if (origin === 'menu') {
    await expect(page.locator('#dialogTitle')).toContainText('TOYBOX');
  } else {
    await expect(page.locator('#dialogTitle')).toContainText('Pause');
  }
}

async function openOptionsOrigin(page: Page, origin: 'menu' | 'pause'): Promise<void> {
  await page.goto(url);
  if (origin === 'menu') {
    await openOptionsFromMenu(page);
  } else {
    await openOptionsFromPause(page);
  }
}

async function enterFullscreen(page: Page): Promise<void> {
  await page.locator('#fullscreenBtn').click();
  await expect.poll(async () => fsEl(page)).toBe('app');
  await expect(page.locator('#app')).not.toHaveClass(/compact/);
}

async function exitFullscreen(page: Page): Promise<void> {
  await page.locator('#fullscreenBtn').click();
  await expect.poll(async () => fsEl(page)).toBe(null);
}

test.describe('fullscreen bugfix regressions (Playwright-only)', () => {
  test('review controls stay reachable in native fullscreen (enter/exit twice)', async ({
    page,
  }) => {
    await page.goto(url);

    for (const cycle of [1, 2]) {
      await enterFullscreen(page);
      const reach = await reviewToggleReachable(page);
      expect(reach, `cycle ${cycle} after enter: ${JSON.stringify(reach)}`).toMatchObject({
        ok: true,
      });

      await page.locator('#agent-review-toggle').click();
      await expect(page.locator('#agent-review-panel')).toHaveClass(/open/);
      await page.locator('[data-review-action="close"]').click();
      await expect(page.locator('#agent-review-panel')).not.toHaveClass(/open/);

      await exitFullscreen(page);
      const reachAfter = await reviewToggleReachable(page);
      expect(reachAfter, `cycle ${cycle} after exit: ${JSON.stringify(reachAfter)}`).toMatchObject({
        ok: true,
      });
    }
  });

  for (const viewport of [
    { width: 1280, height: 800, name: '1280x800' },
    { width: 1920, height: 1080, name: '1920x1080' },
  ]) {
    for (const origin of ['menu', 'pause'] as const) {
      test(`options dialog not clipped in fullscreen from ${origin} (${viewport.name})`, async ({
        page,
      }) => {
        await page.setViewportSize({ width: viewport.width, height: viewport.height });
        await openOptionsOrigin(page, origin);
        const before = await optionsGeometry(page);
        expect(before, 'before geometry missing').not.toBeNull();

        await backToOrigin(page, origin);
        await enterFullscreen(page);
        await page.getByRole('button', { name: 'Options', exact: true }).click();
        await expect(page.locator('#dialogTitle')).toContainText('Options');
        const during = await optionsGeometry(page);
        expect(
          during?.overflowing,
          `overflowing during fullscreen: ${JSON.stringify(during)}`,
        ).toEqual([]);
        expect(
          during?.scrollOverflow ?? 999,
          `scrollOverflow during fullscreen: ${JSON.stringify(during)}`,
        ).toBeLessThanOrEqual(0);

        await backToOrigin(page, origin);
        await exitFullscreen(page);
        await page.getByRole('button', { name: 'Options', exact: true }).click();
        await expect(page.locator('#dialogTitle')).toContainText('Options');
        const after = await optionsGeometry(page);
        expect(
          { w: after?.w, x: after?.x, y: after?.y },
          `after != before: before=${JSON.stringify(before)} after=${JSON.stringify(after)}`,
        ).toEqual({ w: before?.w, x: before?.x, y: before?.y });
      });
    }
  }

  test('simulated: requestFullscreen rejection falls back cleanly', async ({ page }) => {
    await page.goto(url);
    await page.evaluate(() => {
      const app = document.getElementById('app');
      if (!app) return;
      (app as HTMLElement & { requestFullscreen: () => Promise<void> }).requestFullscreen = () =>
        Promise.reject(new DOMException('Denied', 'NotAllowedError'));
    });
    await page.locator('#fullscreenBtn').click();
    await expect(page.locator('#fullscreenBtn')).toHaveText('Fullscreen unavailable');
    await expect(page.locator('#fullscreenBtn')).toBeDisabled();
    await expect.poll(async () => fsEl(page)).toBe(null);
    await expect(page.locator('#app')).not.toHaveClass(/immersive/);
    const fullscreenEnabled = await page.evaluate(() => document.fullscreenEnabled);
    expect(fullscreenEnabled).toBe(true);
  });
});
