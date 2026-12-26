import { ENEMY_REGISTRY, enemyEntryForSymbol } from '../sim/enemy-registry';
import type { PlayerLoadout } from '../sim/chassis';
import { enemyCounts, gateCountForMap, type MapData, type MapValidation } from '../sim/maps';
import type { Mode, RunKind } from '../sim/types';
import { chassisSilhouette, enemyIconMarkup, PLAYER_COLORS } from './unit-icons';

export type MenuScreen = 'modes' | 'levels' | 'options' | 'controls' | 'confirm' | 'tanks';

export interface LevelSelectOptions {
  readonly maps: readonly MapData[];
  readonly mode: Mode;
  readonly selectedRoom: number;
  readonly checks?: readonly MapValidation[];
  readonly tanksLabel?: string;
  readonly loadout?: PlayerLoadout;
  readonly launchLabel?: string;
  readonly runKind?: RunKind;
  readonly helperText?: string;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function roomNumber(index: number): string {
  return String(index + 1).padStart(2, '0');
}

/** Fallback label when a map has no authored name. */
export function fallbackMapName(runKind: RunKind, room: number): string {
  return `${runKind === 'horde' ? 'Arena' : 'Room'} ${String(room + 1)}`;
}

function hordeLegendMarkup(): string {
  const items = ENEMY_REGISTRY.map(
    (entry) =>
      `<span class="level-preview__legend-item" data-kind="${entry.kind}">${enemyIconMarkup(entry.kind, `legend-${entry.kind}`)}<span>${escapeHtml(entry.name)}</span></span>`,
  ).join('');
  return `<div class="level-preview__legend" aria-label="Enemy types">${items}</div>`;
}

function selectedRoomFor(maps: readonly MapData[], requested: number): number {
  if (maps.length === 0) {
    return 0;
  }
  if (!Number.isInteger(requested)) {
    return 0;
  }
  return Math.min(Math.max(requested, 0), maps.length - 1);
}

export function validRoomOrFirst(checks: readonly MapValidation[], preferred: number): number {
  if (checks[preferred]?.ok === true) {
    return preferred;
  }
  const first = checks.findIndex((check) => check.ok);
  return first >= 0 ? first : 0;
}

function loadoutIcons(loadout: PlayerLoadout | undefined, mode: Mode, className: string): string {
  if (loadout === undefined) {
    return '';
  }
  const first = chassisSilhouette(loadout[0], PLAYER_COLORS[0], className);
  return mode === 'solo'
    ? first
    : first + chassisSilhouette(loadout[1], PLAYER_COLORS[1], className);
}

function mapPreviewSvg(map: MapData): string {
  const rows = map.grid.trim().split(/\r?\n/);
  const columns = rows.reduce((widest, row) => Math.max(widest, row.length), 0);
  const cells: string[] = [];

  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x += 1) {
      const cell = row[x];
      if (cell === '#') {
        cells.push(
          `<rect x="${String(x + 0.06)}" y="${String(y + 0.06)}" width="0.88" height="0.88" rx="0.1" fill="#e2c38f" stroke="#8a6232" stroke-width="0.07"/>`,
        );
      } else if (cell === 'C') {
        cells.push(
          `<rect x="${String(x + 0.08)}" y="${String(y + 0.08)}" width="0.84" height="0.84" rx="0.12" fill="#c59563" stroke="#6b4423" stroke-width="0.07"/>`,
        );
      } else if (cell === 'O') {
        cells.push(
          `<circle cx="${String(x + 0.5)}" cy="${String(y + 0.5)}" r="0.38" fill="#ec4899" stroke="#831843" stroke-width="0.07"/><circle cx="${String(x + 0.5)}" cy="${String(y + 0.5)}" r="0.17" fill="#fde047" stroke="#a16207" stroke-width="0.05"/>`,
        );
      } else if (cell === '1' || cell === '2') {
        cells.push(
          `<circle cx="${String(x + 0.5)}" cy="${String(y + 0.5)}" r="0.34" fill="#4ade80" stroke="#166534" stroke-width="0.08"/>`,
        );
      } else if (cell !== undefined) {
        const enemy = enemyEntryForSymbol(ENEMY_REGISTRY, cell);
        if (enemy === undefined) {
          continue;
        }
        const radius = cell === cell.toUpperCase() ? 0.32 : 0.24;
        cells.push(
          `<circle cx="${String(x + 0.5)}" cy="${String(y + 0.5)}" r="${String(radius)}" fill="${enemy.previewColor}" stroke="#1f2937" stroke-width="0.07"/>`,
        );
      }
    }
  });

  return `<svg class="level-preview__map" viewBox="0 0 ${String(columns)} ${String(rows.length)}" aria-hidden="true" focusable="false"><rect width="${String(columns)}" height="${String(rows.length)}" fill="#12314e"/><rect x="0.1" y="0.1" width="${String(columns - 0.2)}" height="${String(rows.length - 0.2)}" rx="0.2" fill="none" stroke="#93c5fd" stroke-width="0.08" stroke-dasharray="0.35 0.25"/>${cells.join('')}</svg>`;
}

function enemyLabel(map: MapData, mode: Mode, runKind: RunKind = 'campaign'): string {
  if (runKind === 'horde') {
    const gates = gateCountForMap(map);
    return `${String(gates)} ${gates === 1 ? 'gate' : 'gates'} · endless waves`;
  }
  const counts = enemyCounts(map.grid);
  const count = mode === 'solo' ? counts.solo : counts.coop;
  return `${String(count)} ${count === 1 ? 'enemy' : 'enemies'}`;
}

function rowMarkup(
  map: MapData,
  index: number,
  mode: Mode,
  selected: number,
  check: MapValidation | undefined,
  runKind: RunKind,
): string {
  const stage = roomNumber(index);
  const isSelected = index === selected;
  const invalid = check !== undefined && !check.ok;
  const reason = invalid ? (check.errors[0] ?? 'Invalid map.') : '';
  const enemies = enemyLabel(map, mode, runKind);
  const badge =
    runKind === 'horde'
      ? `${String(gateCountForMap(map))} ${gateCountForMap(map) === 1 ? 'gate' : 'gates'}`
      : String(enemyCounts(map.grid)[mode]);
  const prefix = runKind === 'horde' ? 'Arena' : 'Room';
  return `<button type="button" class="lrow${isSelected ? ' lrow--selected' : ''}${invalid ? ' lrow--invalid' : ''}" data-action="level" data-room="${String(index)}" aria-pressed="${String(isSelected)}"${invalid ? ' disabled aria-disabled="true"' : ''} aria-label="${prefix} ${stage}: ${escapeHtml(map.name)}, ${enemies}${invalid ? ` (unavailable: ${escapeHtml(reason)})` : ''}"><span class="lrow__number" aria-hidden="true">${stage}</span><span class="lrow__name">${escapeHtml(map.name)}</span><span class="lrow__enemies" aria-hidden="true">${badge}</span></button>`;
}

export function levelPreviewMarkup(options: LevelSelectOptions): string {
  const selected = selectedRoomFor(options.maps, options.selectedRoom);
  const selectedMap = options.maps[selected];
  const selectedCheck = options.checks?.[selected];
  const runKind = options.runKind ?? 'campaign';
  const launchText = escapeHtml(options.launchLabel ?? 'Roll out!');
  if (selectedMap === undefined) {
    return `<div class="level-preview__empty">Choose a blueprint</div><button type="button" class="wood-btn wood-btn-green level-preview__launch" data-action="launch" disabled>${launchText} <span aria-hidden="true">▶</span></button>`;
  }

  const invalid = selectedCheck !== undefined && !selectedCheck.ok;
  const reason = invalid ? (selectedCheck.errors[0] ?? 'Invalid map.') : '';
  const launchDisabled = selectedCheck?.ok === false;
  const icons = loadoutIcons(options.loadout, options.mode, 'chassis-icon');
  const loadoutLine = options.tanksLabel
    ? `<small class="level-preview__loadout">${icons}<span>${escapeHtml(options.tanksLabel)}</span></small>`
    : '';
  const titlePrefix = runKind === 'horde' ? 'Arena' : 'Room';
  const legend = runKind === 'horde' ? hordeLegendMarkup() : '';
  const kindLine =
    runKind === 'horde'
      ? options.mode === 'solo'
        ? 'Horde solo'
        : 'Horde co-op'
      : options.mode === 'solo'
        ? 'Solo practice'
        : 'Two-player co-op';
  return `<span class="level-preview__frame">${mapPreviewSvg(selectedMap)}</span><div class="level-preview__info"><b id="selectedStageTitle">${titlePrefix} ${roomNumber(selected)}: ${escapeHtml(selectedMap.name)}</b><small>${escapeHtml(selectedMap.hint)}</small><small>${enemyLabel(selectedMap, options.mode, runKind)} · ${kindLine}</small>${legend}${loadoutLine}${invalid ? `<span class="level-preview__problem">Map error: ${escapeHtml(reason)}</span>` : ''}</div><button type="button" class="wood-btn wood-btn-green level-preview__launch" data-action="launch"${launchDisabled ? ' disabled' : ''}>${launchText} <span aria-hidden="true">▶</span></button>`;
}

export function levelSelectMarkup(options: LevelSelectOptions): string {
  const selected = selectedRoomFor(options.maps, options.selectedRoom);
  const runKind = options.runKind ?? 'campaign';
  const modeLabel =
    (runKind === 'horde' ? 'Horde · ' : '') +
    (options.mode === 'solo' ? '1 player' : '2 player co-op');
  const rows = options.maps
    .map((map, index) =>
      rowMarkup(map, index, options.mode, selected, options.checks?.[index], runKind),
    )
    .join('');
  const icons = loadoutIcons(options.loadout, options.mode, 'chassis-icon');
  const tanksChip = options.tanksLabel
    ? `<button type="button" class="wood-btn wood-btn-small level-select__tanks" data-action="tanks"><span class="level-select__tanks-icons">${icons}</span>${escapeHtml(options.tanksLabel)} <span class="level-select__tanks-caret" aria-hidden="true">▾</span></button>`
    : '';
  const helper =
    options.helperText === undefined || options.helperText === ''
      ? ''
      : `<p class="level-select__helper">${escapeHtml(options.helperText)}</p>`;

  const listLabel = runKind === 'horde' ? 'Horde arenas' : 'Campaign rooms';
  return `<div class="level-select__toolbar"><span class="level-select__mode">${modeLabel}</span>${tanksChip}<span class="level-select__counter" id="levelCounter" aria-live="polite">${String(selected + 1)} / ${String(options.maps.length)}</span></div>${helper}<div class="lbody"><div class="llist" id="levelList" role="group" aria-label="${listLabel}">${rows}</div><div class="lprev" id="levelPreview">${levelPreviewMarkup(options)}</div></div><div class="level-select__footer"><button type="button" class="wood-btn wood-btn-small level-select__back" data-action="back-modes"><span aria-hidden="true">←</span> Back</button></div>`;
}
