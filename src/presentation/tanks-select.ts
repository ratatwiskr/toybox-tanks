import {
  BULWARK_BUMPER,
  CHASSIS,
  CHASSIS_ORDER,
  MORTAR_WEAPON,
  type ChassisId,
  type PlayerLoadout,
} from '../sim/chassis';
import type { Mode } from '../sim/types';
import { chassisSilhouette, PLAYER_COLORS } from './unit-icons';

export interface TanksSelectOptions {
  readonly mode: Mode;
  readonly loadout: PlayerLoadout;
  readonly midRoomChanged?: boolean;
  readonly helperText?: string;
}

interface ChassisCard {
  readonly id: ChassisId;
  readonly label: string;
  readonly description: string;
  readonly stats: string;
}

function mineLabel(count: number): string {
  return `${String(count)} ${count === 1 ? 'mine' : 'mines'}`;
}

const CARD_INFO: Record<ChassisId, Omit<ChassisCard, 'id'>> = {
  striker: {
    label: 'Striker',
    description: 'Fast direct fire. Lays mines.',
    stats: `${String(CHASSIS.striker.wallBounces)} wall bounce · ${mineLabel(CHASSIS.striker.mineStock)}`,
  },
  mortar: {
    label: 'Mortar',
    description: 'Lobs over walls. Tap or hold to fire.',
    stats: `Lobs over walls · ${String(MORTAR_WEAPON.lobCooldown)} s lob`,
  },
  bulwark: {
    label: 'Bulwark',
    description: 'Front bumper deflects one shell, then recharges. Shots do not bounce.',
    stats: `No wall bounce · ${String(BULWARK_BUMPER.cooldown)} s bumper`,
  },
  decoy: {
    label: 'Decoy',
    description: 'Fast and unarmed. Enemies aim at it.',
    stats: 'No weapons · no turret · fastest',
  },
};

const CARDS: readonly ChassisCard[] = CHASSIS_ORDER.map((id) => ({ id, ...CARD_INFO[id] }));

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

export function chassisName(id: ChassisId): string {
  return CARD_INFO[id].label;
}

function cardMarkup(player: number, selected: ChassisId, card: ChassisCard, color: string): string {
  const checked = card.id === selected;
  return `<button type="button" class="tank-card${checked ? ' tank-card--selected' : ''}" role="radio" aria-checked="${String(checked)}" data-action="tank-pick" data-player="${String(player)}" data-chassis="${card.id}">${chassisSilhouette(card.id, color)}<span class="tank-card__body"><b class="tank-card__name">${escapeHtml(card.label)}</b><small class="tank-card__desc">${escapeHtml(card.description)}</small><small class="tank-card__stats">${escapeHtml(card.stats)}</small></span></button>`;
}

function rowMarkup(player: number, selected: ChassisId, label: string, color: string): string {
  const cards = CARDS.map((card) => cardMarkup(player, selected, card, color)).join('');
  return `<div class="tank-pick-row"><span class="tank-pick-row__label">${escapeHtml(label)}</span><div class="tank-pick-row__cards" role="radiogroup" aria-label="${escapeHtml(label)} chassis">${cards}</div></div>`;
}

export function tanksLabel(loadout: PlayerLoadout, mode: Mode): string {
  if (mode === 'solo') return `Loadout: ${chassisName(loadout[0])}`;
  return `Loadout: ${chassisName(loadout[0])} · ${chassisName(loadout[1])}`;
}

export function tanksPrimaryAction(midRoomChanged: boolean): {
  readonly action: 'tanks-done' | 'tanks-restart';
  readonly label: string;
} {
  return midRoomChanged
    ? { action: 'tanks-restart', label: 'Restart with new tanks' }
    : { action: 'tanks-done', label: 'Done' };
}

export function tanksSelectMarkup(options: TanksSelectOptions): string {
  const rows =
    options.mode === 'solo'
      ? rowMarkup(0, options.loadout[0], 'P1 tank', PLAYER_COLORS[0])
      : rowMarkup(0, options.loadout[0], 'P1 tank', PLAYER_COLORS[0]) +
        rowMarkup(1, options.loadout[1], 'P2 tank', PLAYER_COLORS[1]);
  const changed = options.midRoomChanged === true;
  const primary = tanksPrimaryAction(changed);
  const done = changed
    ? '<button type="button" class="wood-btn" data-action="tanks-done">Done</button>'
    : '';
  const note = changed
    ? 'Restart room to use new tanks.'
    : 'Pick for the next room. Changes apply on restart or next launch.';
  const helper =
    options.helperText === undefined || options.helperText === ''
      ? ''
      : `<p class="tanks-select__helper">${escapeHtml(options.helperText)}</p>`;
  return `<div class="tanks-select"><div class="tanks-select__head"><h2 id="dialogTitle" class="tanks-select__title">Choose tanks</h2><p class="tanks-select__note">${note}</p></div><div class="tanks-select__scroll"><div class="tanks-select__rows">${rows}</div>${helper}</div><div class="tanks-select__actions"><button type="button" class="wood-btn wood-btn-green" data-action="${primary.action}">${escapeHtml(primary.label)}</button>${done}<button type="button" class="wood-btn" data-action="tanks-back">Back</button></div></div>`;
}
