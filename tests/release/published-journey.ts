import { expect, type APIRequestContext, type BrowserContext, type Page } from '@playwright/test';

export interface PageHealth {
  readonly errors: string[];
  readonly assetUrls: Set<string>;
}

/**
 * Collects errors that indicate a broken build and the same-origin assets a page requested.
 * Cancelled requests are deliberately not an error: browsers abort in-flight media when a page
 * navigates or closes, which depends on network timing. Missing assets are caught by the
 * response status check and by `collectAssetProblems`.
 */
export function watchPage(page: Page, baseURL: string): PageHealth {
  const origin = new URL(baseURL).origin;
  const errors: string[] = [];
  const assetUrls = new Set<string>();
  page.on('pageerror', (error) => {
    errors.push(`pageerror: ${error.message}`);
  });
  page.on('console', (message) => {
    if (message.type() === 'error') {
      errors.push(`console: ${message.text()}`);
    }
  });
  page.on('response', (response) => {
    if (response.status() >= 400) {
      errors.push(`HTTP ${String(response.status())}: ${response.url()}`);
    }
  });
  page.on('request', (request) => {
    if (request.resourceType() === 'document') return;
    const url = new URL(request.url());
    if (url.origin !== origin) return;
    url.hash = '';
    assetUrls.add(url.href);
  });
  return { errors, assetUrls };
}

const EXPECTED_CONTENT_TYPES: readonly (readonly [RegExp, RegExp])[] = [
  [/\.m?js$/i, /javascript/i],
  [/\.css$/i, /^text\/css/i],
  [/\.(mp3|wav)$/i, /^audio\//i],
];

/** Fetches each URL outside the page so cancelled browser requests cannot affect the result. */
export async function collectAssetProblems(
  request: APIRequestContext,
  urls: readonly string[],
): Promise<string[]> {
  const problems: string[] = [];
  for (const url of urls) {
    const response = await request.get(url, { timeout: 30_000 });
    if (!response.ok()) {
      problems.push(`HTTP ${String(response.status())}: ${url}`);
      continue;
    }
    const body = await response.body();
    if (body.length === 0) {
      problems.push(`empty body: ${url}`);
    }
    const rule = EXPECTED_CONTENT_TYPES.find(([extension]) =>
      extension.test(new URL(url).pathname),
    );
    const contentType = response.headers()['content-type'] ?? '';
    if (rule !== undefined && !rule[1].test(contentType)) {
      problems.push(`content-type "${contentType}": ${url}`);
    }
  }
  return problems;
}

export async function openTitleScreen(page: Page, path = './'): Promise<void> {
  const response = await page.goto(path);
  expect(response?.ok()).toBe(true);
  await expect(page).toHaveTitle(/Toybox Tanks/);
  await expect(page.locator('#dialogTitle')).toContainText('Small tanks.');
  await expect(page.locator('#game')).toBeVisible();
}

export async function playCoopAndPause(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Start two-player co-op', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#modeInfo')).toContainText('Local co-op');
  await page.keyboard.press('Escape');
  await expect(page.locator('#dialogTitle')).toContainText('Tabletop timeout');
  await page.keyboard.press('Escape');
  await expect(page.locator('#overlay')).toBeHidden();
}

export async function playSolo(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Solo practice', exact: true }).click();
  await page.getByRole('button', { name: /Roll out!/ }).click();
  await expect(page.locator('#overlay')).toBeHidden();
  await expect(page.locator('#modeInfo')).toContainText('Solo practice');
  await expect(page.locator('#hp2')).toContainText('SOLO');
}

export async function expectBridgePrivate(page: Page): Promise<void> {
  await openTitleScreen(page, './?test=1');
  const exposed = await page.evaluate(() => '__TOYBOX_TEST__' in window);
  expect(exposed).toBe(false);
}

/**
 * Runs one journey phase on a fresh page and asserts its health before closing the page, so a
 * running game is never navigated away from while its media is still streaming.
 */
export async function runPhase(
  context: BrowserContext,
  baseURL: string,
  phase: (page: Page) => Promise<void>,
): Promise<string[]> {
  const page = await context.newPage();
  const health = watchPage(page, baseURL);
  try {
    await phase(page);
    expect(health.errors, health.errors.join('\n')).toEqual([]);
    return [...health.assetUrls];
  } finally {
    await page.close();
  }
}
