import { HORDE, hordeAliveCount, waveComposition, type WaveGroup } from '../sim/horde';
import { ENEMY_REGISTRY, enemyEntryForKind } from '../sim/enemy-registry';
import type { HordeStats, World } from '../sim/types';

export interface HordeBannerModel {
  readonly title: string;
  readonly note: string;
  readonly progress: number;
  readonly icons: string;
}

export interface HordeHudModel {
  readonly wave: number;
  readonly alive: number;
  readonly queued: number;
  readonly countsText: string;
  readonly icons: string;
  readonly banner: HordeBannerModel | null;
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export function formatHordeTime(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${String(minutes).padStart(2, '0')}:${String(rest).padStart(2, '0')}`;
}

export function hordeSummary(stats: HordeStats, bestWave: number): string {
  const stopped = `${String(stats.enemiesDestroyed)} ${stats.enemiesDestroyed === 1 ? 'tank' : 'tanks'} stopped`;
  const downs = `${String(stats.playerDowns)} ${stats.playerDowns === 1 ? 'down' : 'downs'}`;
  const revives = `${String(stats.waveRevives)} ${stats.waveRevives === 1 ? 'revive' : 'revives'}`;
  return (
    `Reached wave ${String(stats.wavesReached)} · cleared ${String(stats.wavesCleared)} · ${stopped} · ${downs} · ${revives} · ${formatHordeTime(stats.time)}\n` +
    `Best this session: wave ${String(bestWave)}`
  );
}

export function waveCompositionText(groups: readonly WaveGroup[]): string {
  return groups
    .map((group) => {
      const entry = enemyEntryForKind(ENEMY_REGISTRY, group.kind);
      return `${entry?.label ?? '?'}×${String(group.count)}`;
    })
    .join(' · ');
}

export function waveCompositionMarkup(groups: readonly WaveGroup[]): string {
  return groups
    .map((group) => {
      const entry = enemyEntryForKind(ENEMY_REGISTRY, group.kind);
      const color = entry?.previewColor ?? '#b86280';
      const label = entry?.label ?? '?';
      return `<span class="wave-icon" title="${group.kind}"><i style="background:${color}"></i>${label}${String(group.count)}</span>`;
    })
    .join('');
}

export function hordeHudModel(world: World): HordeHudModel | null {
  if (world.runKind !== 'horde' || world.horde === null) return null;
  const horde = world.horde;
  const alive = hordeAliveCount(world);
  const queued = horde.queue.length;
  const wave = horde.wave;
  const currentGroups = waveComposition(wave);
  const icons = waveCompositionMarkup(currentGroups);
  const countsText = `${String(alive)} alive · ${String(queued)} queued`;

  if (horde.phase === 'intermission') {
    const seconds = Math.max(0, Math.ceil(horde.intermissionLeft));
    const progress = clamp01(1 - horde.intermissionLeft / HORDE.intermission);
    return {
      wave,
      alive,
      queued,
      countsText,
      icons,
      banner: {
        title:
          wave > 1
            ? `Wave ${String(wave - 1)} cleared`
            : `Wave ${String(wave)} — next in ${String(seconds)}…`,
        note: `Next: ${waveCompositionText(currentGroups)}`,
        progress,
        icons,
      },
    };
  }

  if (horde.phase === 'gate-telegraph') {
    const seconds = Math.max(0, Math.ceil(horde.telegraphLeft));
    const total = currentGroups.reduce((sum, group) => sum + group.count, 0);
    const progress = clamp01(1 - horde.telegraphLeft / HORDE.telegraph);
    return {
      wave,
      alive,
      queued,
      countsText,
      icons,
      banner: {
        title: `Wave ${String(wave)} incoming`,
        note: `${String(seconds)}s · ${String(total)} incoming`,
        progress,
        icons,
      },
    };
  }

  return { wave, alive, queued, countsText, icons, banner: null };
}
