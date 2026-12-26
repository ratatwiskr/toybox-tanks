import { HORDE, hordeAliveCount, waveComposition, type WaveGroup } from '../sim/horde';
import { ENEMY_REGISTRY, enemyEntryForKind } from '../sim/enemy-registry';
import type { PlayerLoadout } from '../sim/chassis';
import type { HordeStats, Mode, World } from '../sim/types';
import { chassisName } from './tanks-select';
import { chassisSilhouette, enemyIconMarkup, PLAYER_COLORS } from './unit-icons';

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

export interface HordeSummaryOptions {
  readonly bestWave: number;
  readonly newBest: boolean;
  readonly mode: Mode;
  readonly loadout: PlayerLoadout;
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

function enemyName(kind: WaveGroup['kind']): string {
  return enemyEntryForKind(ENEMY_REGISTRY, kind)?.name ?? kind;
}

export interface SessionBestTransition {
  readonly bestWave: number;
  readonly newBest: boolean;
}

/** Session best is in-memory only; the badge needs a prior best to beat. */
export function sessionBestTransition(
  previousBest: number | null,
  wave: number,
): SessionBestTransition {
  return {
    bestWave: previousBest === null ? wave : Math.max(previousBest, wave),
    newBest: previousBest !== null && wave > previousBest,
  };
}

export function hordeSummaryMarkup(stats: HordeStats, options: HordeSummaryOptions): string {
  const clearedLabel = `waves cleared ${String(stats.wavesCleared)}`;
  const stoppedLabel = stats.enemiesDestroyed === 1 ? 'tank stopped' : 'tanks stopped';
  const bestBadge = options.newBest
    ? '<span class="horde-summary__badge">New session best</span>'
    : '';
  const kills = ENEMY_REGISTRY.map((entry) => {
    const count = stats.killsByKind[entry.kind];
    const muted = count === 0 ? ' horde-kill--zero' : '';
    return `<div class="horde-kill${muted}" style="--kind-accent:${entry.previewColor}">${enemyIconMarkup(entry.kind, `summary-${entry.kind}`)}<span class="horde-kill__name">${entry.name}</span><span class="horde-kill__count">${String(count)}</span></div>`;
  }).join('');

  const playerIndexes: readonly (0 | 1)[] = options.mode === 'solo' ? [0] : [0, 1];
  const players = playerIndexes
    .map((index) => {
      const chassis = options.loadout[index];
      const playerKills = stats.playerKills[index];
      const downs = stats.downsByPlayer[index];
      return `<div class="horde-player horde-player--p${String(index + 1)}">${chassisSilhouette(chassis, PLAYER_COLORS[index], 'chassis-icon')}<div class="horde-player__body"><b>P${String(index + 1)} · ${chassisName(chassis)}</b><small>${String(playerKills)} ${playerKills === 1 ? 'kill' : 'kills'} · ${String(downs)} ${downs === 1 ? 'down' : 'downs'}</small></div></div>`;
    })
    .join('');

  return `<div class="horde-summary__hero"><div class="horde-summary__stat"><span class="horde-summary__value">${String(stats.wavesReached)}</span><span class="horde-summary__label">Wave reached</span><small>${clearedLabel}</small></div><div class="horde-summary__stat"><span class="horde-summary__value">${String(stats.enemiesDestroyed)}</span><span class="horde-summary__label">Eliminations</span><small>${stoppedLabel}</small></div><div class="horde-summary__stat"><span class="horde-summary__value">${formatHordeTime(stats.time)}</span><span class="horde-summary__label">Survival time</span><small>${String(stats.waveRevives)} ${stats.waveRevives === 1 ? 'revive' : 'revives'}</small></div><div class="horde-summary__stat horde-summary__stat--best"><span class="horde-summary__value">${String(options.bestWave)}</span><span class="horde-summary__label">Best this session</span>${bestBadge}</div></div><div class="horde-summary__kills">${kills}</div><div class="horde-summary__players">${players}</div>`;
}

export function waveCompositionText(groups: readonly WaveGroup[]): string {
  return groups.map((group) => `${enemyName(group.kind)} ×${String(group.count)}`).join(' · ');
}

export function waveCompositionMarkup(groups: readonly WaveGroup[]): string {
  return groups
    .map(
      (group) =>
        `<span class="wave-icon" data-kind="${group.kind}">${enemyIconMarkup(group.kind, `wave-${group.kind}`)}<span>${String(group.count)}</span></span>`,
    )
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
        note: `${String(seconds)}s · ${waveCompositionText(currentGroups)} · ${String(total)} incoming`,
        progress,
        icons,
      },
    };
  }

  return { wave, alive, queued, countsText, icons, banner: null };
}
