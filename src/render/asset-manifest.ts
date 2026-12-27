import { CONFIG } from '../config.ts';
import { KINDS } from '../sim/kinds.ts';

export interface AssetDef {
  id: string;
  file: string;
  kind: 'tank' | 'cork' | 'tile' | 'sprite' | 'fx' | 'decal';
  sizeTiles: number;
}

// Artwork size is presentation-only. Collision radii stay in CONFIG and KINDS.
const TANK_SIZE = (CONFIG.tankRadius * 2.85) / CONFIG.tile;
const BRUISER_SIZE = (KINDS.bruiser.r * 2.85) / CONFIG.tile;
const POM_MARKER_SIZE = (KINDS.lobber.blast * 2) / CONFIG.tile;

export const ASSET_MANIFEST = {
  'tank-p1': { id: 'tank-p1', file: 'tank-p1.svg', kind: 'tank', sizeTiles: TANK_SIZE },
  'tank-p2': { id: 'tank-p2', file: 'tank-p2.svg', kind: 'tank', sizeTiles: TANK_SIZE },
  'tank-mortar-p1': {
    id: 'tank-mortar-p1',
    file: 'tank-mortar.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-mortar-p2': {
    id: 'tank-mortar-p2',
    file: 'tank-mortar-p2.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-bulwark-p1': {
    id: 'tank-bulwark-p1',
    file: 'tank-bulwark-p1.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-bulwark-p2': {
    id: 'tank-bulwark-p2',
    file: 'tank-bulwark-p2.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-sentry': {
    id: 'tank-sentry',
    file: 'tank-sentry.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-roamer': {
    id: 'tank-roamer',
    file: 'tank-roamer.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-bruiser': {
    id: 'tank-bruiser',
    file: 'tank-bruiser.svg',
    kind: 'tank',
    sizeTiles: BRUISER_SIZE,
  },
  'tank-lobber': {
    id: 'tank-lobber',
    file: 'tank-lobber.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  'tank-prankster': {
    id: 'tank-prankster',
    file: 'tank-prankster.svg',
    kind: 'tank',
    sizeTiles: TANK_SIZE,
  },
  wall: { id: 'wall', file: 'wall.svg', kind: 'tile', sizeTiles: 1 },
  'cork-3': { id: 'cork-3', file: 'cork-3.svg', kind: 'cork', sizeTiles: 1 },
  'cork-2': { id: 'cork-2', file: 'cork-2.svg', kind: 'cork', sizeTiles: 1 },
  'cork-1': { id: 'cork-1', file: 'cork-1.svg', kind: 'cork', sizeTiles: 1 },
  'prop-bumper': {
    id: 'prop-bumper',
    file: 'prop-bumper.svg',
    kind: 'sprite',
    sizeTiles: 1,
  },
  'prop-horde-gate': {
    id: 'prop-horde-gate',
    file: 'prop-horde-gate.svg',
    kind: 'sprite',
    sizeTiles: 1,
  },
  'mine-armed': { id: 'mine-armed', file: 'mine-armed.svg', kind: 'sprite', sizeTiles: 0.6 },
  'mine-unarmed': {
    id: 'mine-unarmed',
    file: 'mine-unarmed.svg',
    kind: 'sprite',
    sizeTiles: 0.6,
  },
  pom: { id: 'pom', file: 'pom.svg', kind: 'sprite', sizeTiles: 0.4 },
  'pom-marker': {
    id: 'pom-marker',
    file: 'pom-marker.svg',
    kind: 'sprite',
    sizeTiles: POM_MARKER_SIZE,
  },
  'shell-player': {
    id: 'shell-player',
    file: 'shell-player.svg',
    kind: 'sprite',
    sizeTiles: 0.65,
  },
  'shell-p2': {
    id: 'shell-p2',
    file: 'shell-p2.svg',
    kind: 'sprite',
    sizeTiles: 0.65,
  },
  'shell-enemy': {
    id: 'shell-enemy',
    file: 'shell-enemy.svg',
    kind: 'sprite',
    sizeTiles: 0.65,
  },
  'shell-player-bounced': {
    id: 'shell-player-bounced',
    file: 'shell-player-bounced.svg',
    kind: 'sprite',
    sizeTiles: 0.65,
  },
  'shell-p2-bounced': {
    id: 'shell-p2-bounced',
    file: 'shell-p2-bounced.svg',
    kind: 'sprite',
    sizeTiles: 0.65,
  },
  'shell-enemy-bounced': {
    id: 'shell-enemy-bounced',
    file: 'shell-enemy-bounced.svg',
    kind: 'sprite',
    sizeTiles: 0.65,
  },
  'shell-mortar-p1': {
    id: 'shell-mortar-p1',
    file: 'shell-mortar.svg',
    kind: 'sprite',
    sizeTiles: 0.4,
  },
  'shell-mortar-p2': {
    id: 'shell-mortar-p2',
    file: 'shell-mortar-p2.svg',
    kind: 'sprite',
    sizeTiles: 0.4,
  },
  'fx-spark': { id: 'fx-spark', file: 'fx-spark.svg', kind: 'fx', sizeTiles: 1.2 },
  'fx-poof': { id: 'fx-poof', file: 'fx-poof.svg', kind: 'fx', sizeTiles: 1.2 },
  'fx-explosion': { id: 'fx-explosion', file: 'fx-explosion.svg', kind: 'fx', sizeTiles: 2 },
  'fx-explosion-flash': {
    id: 'fx-explosion-flash',
    file: 'fx-explosion-flash.svg',
    kind: 'fx',
    sizeTiles: 2.2,
  },
  'fx-explosion-debris': {
    id: 'fx-explosion-debris',
    file: 'fx-explosion-debris.svg',
    kind: 'fx',
    sizeTiles: 2.1,
  },
  'fx-explosion-smoke': {
    id: 'fx-explosion-smoke',
    file: 'fx-explosion-smoke.svg',
    kind: 'fx',
    sizeTiles: 2.2,
  },
  'fx-shell-cancel': {
    id: 'fx-shell-cancel',
    file: 'fx-shell-cancel.svg',
    kind: 'fx',
    sizeTiles: 0.75,
  },
  'fx-muzzle-flash': {
    id: 'fx-muzzle-flash',
    file: 'fx-muzzle-flash.svg',
    kind: 'fx',
    sizeTiles: 0.85,
  },
  'fx-ricochet': { id: 'fx-ricochet', file: 'fx-ricochet.svg', kind: 'fx', sizeTiles: 0.95 },
  'fx-pickup-glow': {
    id: 'fx-pickup-glow',
    file: 'fx-pickup-glow.svg',
    kind: 'fx',
    sizeTiles: 1.1,
  },
  'decal-scorch': {
    id: 'decal-scorch',
    file: 'decal-scorch.svg',
    kind: 'decal',
    sizeTiles: 1,
  },
  'decal-cork-crumbs': {
    id: 'decal-cork-crumbs',
    file: 'decal-cork-crumbs.svg',
    kind: 'decal',
    sizeTiles: 1,
  },
} as const satisfies Readonly<Record<string, AssetDef>>;

export type AssetId = keyof typeof ASSET_MANIFEST;
