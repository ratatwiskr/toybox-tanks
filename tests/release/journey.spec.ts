import { expect, test } from '@playwright/test';
import {
  collectAssetProblems,
  expectBridgePrivate,
  openTitleScreen,
  playCoopAndPause,
  playSolo,
  watchPage,
} from './published-journey';

test.describe('built release journey', () => {
  test.skip(
    ({ browserName }) => browserName !== 'chromium',
    'The full journey runs in Chromium; hosted.spec.ts covers the cross-browser smoke.',
  );

  test('plays both modes across a reload, keeps hooks private, and serves healthy assets', async ({
    page,
    request,
    baseURL,
  }) => {
    if (!baseURL) {
      throw new Error('The release journey requires a configured base URL.');
    }
    const health = watchPage(page, baseURL);

    await openTitleScreen(page);
    await playCoopAndPause(page);

    await page.reload();
    await expect(page.locator('#dialogTitle')).toContainText('Small tanks.');
    await playSolo(page);

    await expectBridgePrivate(page);

    expect(health.errors, health.errors.join('\n')).toEqual([]);
    const problems = await collectAssetProblems(request, [...health.assetUrls]);
    expect(problems, problems.join('\n')).toEqual([]);
  });
});
