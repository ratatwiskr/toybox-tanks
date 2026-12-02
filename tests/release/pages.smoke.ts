import { expect, test } from '@playwright/test';
import {
  collectAssetProblems,
  expectBridgePrivate,
  openTitleScreen,
  playCoopAndPause,
  playSolo,
  runPhase,
} from './published-journey';

test('published revision loads, starts both modes, and keeps production hooks private', async ({
  context,
  request,
}, testInfo) => {
  const expectedSHA = process.env.PAGES_EXPECTED_SHA;
  const baseURL = testInfo.project.use.baseURL;
  if (!expectedSHA || !/^[a-f0-9]{40}$/.test(expectedSHA) || !baseURL) {
    throw new Error('The Pages smoke requires PAGES_EXPECTED_SHA and a configured base URL.');
  }

  const markerURL = new URL('deployed-commit.txt', baseURL);
  markerURL.searchParams.set('sha', expectedSHA);
  await expect
    .poll(
      async () => {
        const response = await request.get(markerURL.href, { timeout: 15_000 });
        return response.ok() ? (await response.text()).trim() : `HTTP ${String(response.status())}`;
      },
      { timeout: 120_000, message: 'Pages must serve the commit deployed by this workflow' },
    )
    .toBe(expectedSHA);

  // Each phase uses a fresh page and never navigates away from a running game.
  const assets = new Set<string>();
  const phases = [
    async (page: Parameters<typeof openTitleScreen>[0]) => {
      await openTitleScreen(page);
      await playCoopAndPause(page);
    },
    async (page: Parameters<typeof openTitleScreen>[0]) => {
      await openTitleScreen(page);
      await playSolo(page);
    },
    expectBridgePrivate,
  ];
  for (const phase of phases) {
    for (const url of await runPhase(context, baseURL, phase)) {
      assets.add(url);
    }
  }

  expect(assets.size, 'the pages must request at least one same-origin asset').toBeGreaterThan(0);
  const problems = await collectAssetProblems(request, [...assets]);
  expect(problems, problems.join('\n')).toEqual([]);
});
