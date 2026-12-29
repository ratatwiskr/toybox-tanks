import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { lstat, mkdir, readFile, readdir, rename, unlink, writeFile } from 'node:fs/promises';
import { arch, platform, release } from 'node:os';
import { join } from 'node:path';

import type { VisualOptions } from '../../src/render/visual-options';
import { HORDES, MAPS } from '../../src/sim/maps';
import type { ScenarioName, ScenarioOptions, TestSnapshot } from '../../src/test-bridge';
import { SHELL_TRAIL_WARM_TICKS, VISUAL_SCENES, type VisualSceneId } from '../../src/visual-scenes';

export const catalogueOutput = 'docs/visual-catalogue/current';
const sourcePaths = ['.', ':(exclude)docs/visual-catalogue/**'];

export interface CaptureScene {
  readonly id: string;
  readonly purpose: string;
  readonly scenario: ScenarioName;
  readonly options: ScenarioOptions;
  readonly fixture?: VisualSceneId;
  readonly theme?: string;
  readonly visualOptions?: Partial<VisualOptions>;
  readonly warmRenderTicks?: number;
  readonly viewport: { readonly width: number; readonly height: number };
  readonly mobile?: 'landscape' | 'portrait';
  readonly fullscreen?: boolean;
  readonly views?: readonly ('full' | 'arena' | 'detail')[];
}

export interface CaptureRecord {
  readonly scene: CaptureScene;
  status: 'pending' | 'captured' | 'failed';
  error: string | null;
  state: TestSnapshot | null;
  renderContext: unknown;
  readonly images: Array<{ readonly file: string; readonly sha256: string }>;
}

export function captureScenes(): CaptureScene[] {
  const viewport = { width: 1440, height: 1000 };
  const ordinary: readonly ScenarioName[] = [
    'menu',
    'coop',
    'active-shot',
    'disabled-player',
    'paused',
    'cleared',
    'defeat',
    'completed',
  ];
  const scenes: CaptureScene[] = [
    ...ordinary.map((scenario) => ({
      id: `ui-${scenario}`,
      purpose: `Existing ${scenario} state through the application and production renderer.`,
      scenario,
      options: {},
      viewport,
    })),
    {
      id: 'ui-level-select',
      purpose:
        'Corkboard level select after choosing co-op, with the scrollable room list and selected blueprint preview.',
      scenario: 'level-select',
      options: { mode: 'coop' },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-level-select-bumper-preview',
      purpose:
        'Corkboard level select with a bumper-field room selected, showing rubber bumpers in the blueprint preview.',
      scenario: 'level-select',
      options: { mode: 'coop', room: MAPS.findIndex((map) => map.name === 'Bumper Pinball') },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-horde-level-select',
      purpose: 'Horde arena picker with gate counts and endless-wave labels.',
      scenario: 'level-select',
      options: { mode: 'coop', runKind: 'horde' },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-horde-gate-telegraph',
      purpose: 'Horde gate telegraph: active gates glowing before the wave spawns.',
      scenario: 'horde-gate-telegraph',
      options: { room: 0, mode: 'coop' },
      viewport,
    },
    {
      id: 'ui-horde-fighting',
      purpose: 'Horde wave in progress with live enemies, wave HUD, and banner hidden.',
      scenario: 'horde-fighting',
      options: { room: 0, mode: 'coop' },
      viewport,
      views: ['full', 'arena'],
    },
    {
      id: 'ui-horde-revive',
      purpose: 'Horde wave-clear intermission with a revived teammate and next-wave banner.',
      scenario: 'horde-revive',
      options: { room: 0, mode: 'coop' },
      viewport,
    },
    {
      id: 'ui-horde-defeat',
      purpose:
        'Scrollable vertical horde defeat summary with session best, per-kind kills, player contributions, and bottom actions.',
      scenario: 'horde-defeat',
      options: { room: 0, mode: 'coop', defeatDetails: true },
      viewport,
    },
    {
      id: 'ui-horde-defeat-review',
      purpose:
        'Frozen horde arena with the defeat review panel showing core run stats before opening the summary.',
      scenario: 'horde-defeat',
      options: { room: 0, mode: 'coop' },
      viewport,
      views: ['full', 'arena'],
    },
    {
      id: 'ui-horde-hud-compact',
      purpose: 'Compact landscape horde HUD banner and wave icons.',
      scenario: 'horde-fighting',
      options: { room: 0, mode: 'coop' },
      viewport: { width: 844, height: 390 },
      views: ['full'],
    },
    {
      id: 'ui-level-select-tanks-chip',
      purpose:
        'Corkboard level select showing the selected Bulwark/Mortar chassis chip and silhouettes.',
      scenario: 'level-select',
      options: { mode: 'coop', chassis: ['bulwark', 'mortar'] },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-options',
      purpose:
        'Vertical Options rows including the Style toggle, with a fixed heading, scrollable content, and a bottom Back action on a non-touch viewport.',
      scenario: 'options',
      options: {},
      viewport,
      views: ['full'],
    },
    {
      id: 'theme-example-options',
      purpose: 'Options under the Example theme: the Style row shows the Example label.',
      scenario: 'options',
      options: {},
      theme: 'example',
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-controls',
      purpose:
        'Customize controls screen with P1/P2 tabs, binding slots, conflict summary, and reset actions.',
      scenario: 'controls',
      options: {},
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-tanks',
      purpose:
        'Tanks loadout screen with chassis cards, updated stats, and bottom actions with Decoy selected for P2.',
      scenario: 'tanks',
      options: { chassis: ['striker', 'decoy'] },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-tanks-restart-confirm',
      purpose:
        'Mid-room Tanks restart confirmation asking whether to discard the paused match for new tanks.',
      scenario: 'tanks-restart-confirm',
      options: {},
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-tanks-compact',
      purpose: 'Compact landscape Tanks loadout screen with title, cards, and Done visible.',
      scenario: 'tanks',
      options: { chassis: ['striker', 'decoy'] },
      viewport: { width: 640, height: 300 },
      views: ['full'],
    },
    {
      id: 'ui-tanks-solo',
      purpose: 'Solo Tanks screen with one actual player and Decoy selected for P1.',
      scenario: 'tanks',
      options: { mode: 'solo', chassis: ['decoy', 'striker'] },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-resized-gameplay',
      purpose: 'Gameplay at the existing resized viewport.',
      scenario: 'coop',
      options: {},
      viewport: { width: 1280, height: 720 },
    },

    {
      id: 'ui-hud-coop',
      purpose: 'Co-op HUD pills over the top wall row at desktop size.',
      scenario: 'coop',
      options: {},
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-hud-solo',
      purpose: 'Solo HUD: the P2 pill is hidden while P1 and the room badge remain.',
      scenario: 'solo',
      options: {},
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-hud-844x390',
      purpose: 'HUD pills scale with the stage on an 844x390 phone landscape viewport.',
      scenario: 'coop',
      options: {},
      viewport: { width: 844, height: 390 },
      views: ['full'],
    },
    {
      id: 'ui-hud-mortar',
      purpose: 'Mixed loadout HUD: mortar P1 cooldown meter and striker P2 shell/mine pips.',
      scenario: 'coop',
      options: { chassis: ['mortar', 'striker'] },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-hud-compact-844x390-mixed',
      purpose: 'Mixed loadout HUD and mine-button visibility in 844x390 phone landscape.',
      scenario: 'coop',
      options: { chassis: ['mortar', 'striker'] },
      viewport: { width: 844, height: 390 },
      views: ['full'],
    },
    {
      id: 'ui-hud-bulwark',
      purpose: 'Bulwark HUD: 2-shell magazine, hidden mine pips, and the hull-facing bumper meter.',
      scenario: 'coop',
      options: { chassis: ['bulwark', 'striker'] },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-hud-decoy',
      purpose:
        'Decoy HUD: unarmed label, hidden shell/mine/cooldown readouts, and Striker partner.',
      scenario: 'coop',
      options: { chassis: ['decoy', 'striker'] },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-mine-chain',
      purpose: 'Real armed mine chain scenario showing owner rings and warning pulse.',
      scenario: 'mine-chain',
      options: { chassis: ['striker', 'striker'] },
      viewport,
    },
    {
      id: 'ui-revive-progress',
      purpose: 'Co-op HUD and wreck ring while a partner is halfway through a revive.',
      scenario: 'revive-progress',
      options: {},
      viewport,
    },
    {
      id: 'ui-revive-protected',
      purpose: 'Revived HUD state with protection ring and the shared charge spent.',
      scenario: 'revive-protected',
      options: {},
      viewport,
    },
    {
      id: 'ui-hud-revive-844x390',
      purpose: 'Half-filled revive ring and HUD readout at compact landscape size.',
      scenario: 'revive-progress',
      options: {},
      viewport: { width: 844, height: 390 },
      views: ['full', 'arena'],
    },
    {
      id: 'ui-cleared-swap',
      purpose: 'Room-clear state with mixed chassis so the next-room swap readout is visible.',
      scenario: 'cleared',
      options: { chassis: ['mortar', 'striker'] },
      viewport,
    },
    {
      id: 'ui-defeat-tanks',
      purpose:
        'Defeat review state with mixed chassis and disabled tanks visible behind the frozen-field panel.',
      scenario: 'defeat',
      options: { chassis: ['mortar', 'striker'] },
      viewport,
    },
    {
      id: 'ui-defeat-details',
      purpose: 'Defeat details dialog opened on request after reviewing the frozen arena.',
      scenario: 'defeat',
      options: { defeatDetails: true },
      viewport,
      views: ['full'],
    },
    {
      id: 'ui-defeat-review-compact',
      purpose: 'Compact landscape defeat review panel over the visible frozen arena.',
      scenario: 'defeat',
      options: { chassis: ['mortar', 'striker'] },
      viewport: { width: 844, height: 390 },
      views: ['full'],
    },
    {
      id: 'ui-fullscreen',
      purpose:
        'Native fullscreen shell from the Pause menu with the HUD and the top-most Fullscreen item inside the viewport.',
      scenario: 'paused',
      options: {},
      viewport: { width: 1280, height: 720 },
      fullscreen: true,
      views: ['full'],
    },
    ...HORDES.flatMap((arena, room) => {
      const slug = arena.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      return (['coop', 'solo'] as const).map((mode) => ({
        id: `horde-${slug}-${mode === 'coop' ? '' : 'solo-'}start`,
        purpose: `${arena.name}: real ${mode} horde arena initialization with gates and idle players.`,
        scenario: 'horde' as const,
        options: { room, mode },
        viewport,
      }));
    }),
    ...MAPS.flatMap((map, room) => {
      const slug = map.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
      return (['coop', 'solo'] as const).map((mode) => ({
        id: `campaign-${slug}-${mode === 'coop' ? '' : 'solo-'}start`,
        purpose: `${map.name}: real ${mode} room initialization, zero ticks and intact terrain.`,
        scenario: 'room' as const,
        options: { room, mode },
        viewport,
      }));
    }),
    ...VISUAL_SCENES.map((fixture) => ({
      id: fixture.id,
      purpose: `Synthetic fixture: ${fixture.purpose}`,
      scenario: 'coop' as const,
      options: {},
      fixture: fixture.id,
      ...('warmRenderTicks' in fixture ? { warmRenderTicks: fixture.warmRenderTicks } : {}),
      viewport,
    })),
    {
      id: 'theme-example-svg-atlas',
      purpose:
        'Example theme on the dummy map: every game SVG in one screen so the purple P1 tank and slate wall show against default art.',
      scenario: 'coop',
      options: {},
      fixture: 'svg-atlas',
      theme: 'example',
      viewport,
    },
    {
      id: 'theme-example-coop',
      purpose: 'Example theme in a real co-op room: recolored P1 tank and wall tiles.',
      scenario: 'coop',
      options: {},
      theme: 'example',
      viewport,
      views: ['full', 'arena'],
    },
    {
      id: 'theme-iron-curtain-steppe-svg-atlas',
      purpose:
        'Iron Curtain Steppe theme on the dummy map: the overridden enemy and player vehicles, props, shells, poms, mines, effects, and decals in one screen.',
      scenario: 'coop',
      options: {},
      fixture: 'svg-atlas',
      theme: 'iron-curtain-steppe',
      viewport,
    },
    {
      id: 'theme-night-workbench-options',
      purpose:
        'Options under the Night Workbench theme: the Style row shows the Night Workbench label next to the Trails and Guide halos toggles.',
      scenario: 'options',
      options: {},
      theme: 'night-workbench',
      viewport,
    },
    {
      id: 'theme-night-workbench-svg-atlas',
      purpose:
        'Night Workbench theme on the dummy map: every redrawn game SVG in one screen against the dark workbench floor.',
      scenario: 'coop',
      options: {},
      fixture: 'svg-atlas',
      theme: 'night-workbench',
      viewport,
    },
    {
      id: 'theme-night-workbench-coop',
      purpose:
        'Night Workbench theme in a real co-op room: dark workbench floor, slate walls, and redrawn vehicles.',
      scenario: 'coop',
      options: {},
      theme: 'night-workbench',
      viewport,
      views: ['full', 'arena'],
    },
    {
      id: 'guide-halos-off',
      purpose:
        'The guide-halos fixture with Guide halos off: plain aim guide, Bruiser telegraph, and wreck label colors.',
      scenario: 'coop',
      options: {},
      fixture: 'guide-halos',
      visualOptions: { haloGuides: false },
      viewport,
    },
    {
      id: 'shell-trails-off',
      purpose: 'The same shell-trails fixture with the Trails option off: no trail is drawn.',
      scenario: 'coop',
      options: {},
      fixture: 'shell-trails',
      warmRenderTicks: SHELL_TRAIL_WARM_TICKS,
      visualOptions: { shellTrails: false },
      viewport,
    },
    {
      id: 'theme-night-workbench-trails',
      purpose: 'Night Workbench theme with shell trails over the dark workbench floor.',
      scenario: 'coop',
      options: {},
      fixture: 'shell-trails',
      theme: 'night-workbench',
      warmRenderTicks: SHELL_TRAIL_WARM_TICKS,
      viewport,
    },
    {
      id: 'touch-landscape-gameplay',
      purpose:
        'Real touch UI in compact landscape where the controls overlay the arena: floating zones, resting sticks and the separate mine button.',
      scenario: 'solo',
      options: {},
      viewport: { width: 640, height: 300 },
      mobile: 'landscape',
      views: ['full', 'arena'],
    },
    {
      id: 'touch-landscape-gutter',
      purpose:
        'Real touch UI at 844x390: resting sticks and the mine button in the letterbox gutters without shrinking the arena.',
      scenario: 'solo',
      options: {},
      viewport: { width: 844, height: 390 },
      mobile: 'landscape',
      views: ['full', 'arena'],
    },
    {
      id: 'touch-landscape-mortar',
      purpose: 'Solo Mortar in compact landscape: loaded HUD, touch zones, and hidden mine button.',
      scenario: 'solo',
      options: { mode: 'solo', chassis: ['mortar', 'striker'] },
      viewport: { width: 640, height: 300 },
      mobile: 'landscape',
      views: ['full', 'arena'],
    },
    {
      id: 'touch-landscape-bulwark',
      purpose: 'Solo Bulwark in compact landscape: loaded HUD and hidden mine button.',
      scenario: 'solo',
      options: { mode: 'solo', chassis: ['bulwark', 'striker'] },
      viewport: { width: 640, height: 300 },
      mobile: 'landscape',
      views: ['full', 'arena'],
    },
    {
      id: 'touch-landscape-decoy',
      purpose: 'Solo Decoy in compact landscape: unarmed hull, HUD, and hidden mine button.',
      scenario: 'solo',
      options: { mode: 'solo', chassis: ['decoy', 'striker'] },
      viewport: { width: 640, height: 300 },
      mobile: 'landscape',
      views: ['full', 'arena'],
    },
    {
      id: 'touch-portrait-hint',
      purpose:
        'Portrait touch play stays unblocked with a dismissible Best in landscape hint and visible controls.',
      scenario: 'solo',
      options: {},
      viewport: { width: 390, height: 844 },
      mobile: 'portrait',
      views: ['full'],
    },
  ];
  if (new Set(scenes.map((scene) => scene.id)).size !== scenes.length) {
    throw new Error('Duplicate catalogue scene IDs');
  }
  if (scenes.some((scene) => !/^[a-z0-9-]+$/.test(scene.id))) {
    throw new Error('Unsafe catalogue scene ID');
  }
  return scenes;
}

export function pendingRecords(): CaptureRecord[] {
  return captureScenes().map((scene) => ({
    scene,
    status: 'pending',
    error: null,
    state: null,
    renderContext: null,
    images: [],
  }));
}

export function imageKinds(scene: CaptureScene): readonly string[] {
  return (
    scene.views ?? (scene.fixture === undefined ? ['full', 'arena'] : ['full', 'arena', 'detail'])
  );
}

export function imageHash(bytes: Uint8Array): string {
  return createHash('sha256').update(bytes).digest('hex');
}

function git(args: readonly string[]): string {
  return execFileSync('git', [...args], { encoding: 'utf8' }).trimEnd();
}

export async function sourceProvenance(): Promise<{
  readonly revision: string;
  readonly sourceStatus: string;
  readonly sourceTreeSha256: string;
}> {
  const paths = git([
    'ls-files',
    '--cached',
    '--others',
    '--exclude-standard',
    '-z',
    '--',
    ...sourcePaths,
  ]);
  const digest = createHash('sha256');
  for (const path of [...new Set(paths.split('\0').filter(Boolean))].sort()) {
    digest.update(path).update('\0');
    try {
      digest.update(await readFile(path));
    } catch (error) {
      if (!(error instanceof Error) || !('code' in error) || error.code !== 'ENOENT') {
        throw error;
      }
      digest.update('<deleted>');
    }
  }
  return {
    revision: git(['rev-parse', 'HEAD']),
    sourceStatus: git(['status', '--porcelain=v1', '--untracked-files=all', '--', ...sourcePaths]),
    sourceTreeSha256: digest.digest('hex'),
  };
}

export function captureEnvironment(browser: string): Record<string, string | number> {
  return {
    os: platform(),
    osRelease: release(),
    architecture: arch(),
    node: process.version,
    playwright: execFileSync(
      process.execPath,
      ['node_modules/@playwright/test/cli.js', '--version'],
      { encoding: 'utf8' },
    ).trim(),
    browser,
    deviceScaleFactor: 1,
    colorScheme: 'light',
    reducedMotion: 'reduce',
    locale: 'en-US',
    timezoneId: 'UTC',
  };
}

export async function resetCatalogue(): Promise<void> {
  await mkdir(catalogueOutput, { recursive: true });
  if ((await lstat(catalogueOutput)).isSymbolicLink()) {
    throw new Error('Refusing to clean a symlinked catalogue directory');
  }
  for (const entry of await readdir(catalogueOutput, { withFileTypes: true })) {
    const owned =
      /^[a-z0-9-]+\.(full|arena|detail)(\.attempt-[12])?\.png$/.test(entry.name) ||
      ['index.html', 'manifest.json', 'index.html.tmp', 'manifest.json.tmp'].includes(entry.name);
    if (!owned) {
      continue;
    }
    if (!entry.isFile()) {
      throw new Error(`Refusing to remove non-file catalogue output: ${entry.name}`);
    }
    await unlink(join(catalogueOutput, entry.name));
  }
}

function escape(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export async function writeCatalogue(
  source: Awaited<ReturnType<typeof sourceProvenance>>,
  records: readonly CaptureRecord[],
  environment: Readonly<Record<string, string | number>>,
  finished: boolean,
  runError: string | null = null,
): Promise<void> {
  const complete =
    finished && runError === null && records.every((record) => record.status === 'captured');
  const manifest = {
    schema: 2,
    role: 'revision-render-catalogue-not-approved-baselines',
    finished,
    complete,
    runError,
    source,
    environment,
    comparisonsPerformed: false,
    scenes: records.map((record) => ({
      ...record,
      expectedFiles: imageKinds(record.scene).map((kind) => `${record.scene.id}.${kind}.png`),
    })),
  };
  const sections = records
    .map((record) => {
      const heading = `<h2>${escape(record.scene.id)}: ${record.status.toUpperCase()}</h2>`;
      const purpose = `<p>${escape(record.scene.purpose)}</p>`;
      const error = record.error === null ? '' : `<pre>${escape(record.error)}</pre>`;
      const images = record.images
        .map(
          (image) =>
            `<h3>${escape(image.file)}</h3><img loading="lazy" src="${escape(image.file)}" alt="${escape(image.file)}"><p>SHA-256: <code>${image.sha256}</code></p>`,
        )
        .join('');
      return `<section>${heading}${purpose}${error}${images}</section>`;
    })
    .join('');
  const html = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Toybox Tanks captures</title><style>body{font:16px system-ui;margin:2rem;background:#f3ebdc;color:#242424}section{margin:3rem 0}img{display:block;max-width:100%;height:auto;margin:1rem 0;border:1px solid #777}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}</style><h1>${complete ? 'Complete capture' : 'INCOMPLETE capture'}</h1><p>No image comparisons or baseline approval performed.</p><p>Source: <code>${escape(source.revision)}</code>; ${source.sourceStatus === '' ? 'source clean' : 'source dirty; see manifest'}.</p><p>${String(records.filter((record) => record.status === 'captured').length)} captured; ${String(records.filter((record) => record.status === 'failed').length)} failed; ${String(records.filter((record) => record.status === 'pending').length)} pending.</p><pre>${escape(runError ?? '')}</pre>${sections}</html>\n`;
  await writeFile(join(catalogueOutput, 'index.html.tmp'), html);
  await rename(join(catalogueOutput, 'index.html.tmp'), join(catalogueOutput, 'index.html'));
  await writeFile(
    join(catalogueOutput, 'manifest.json.tmp'),
    `${JSON.stringify(manifest, null, 2)}\n`,
  );
  await rename(join(catalogueOutput, 'manifest.json.tmp'), join(catalogueOutput, 'manifest.json'));
}
