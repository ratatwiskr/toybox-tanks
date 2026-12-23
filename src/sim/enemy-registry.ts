import type { EnemyKind } from './types';

// Single source of truth for enemy symbols, kinds, and presentation colours.
// Keep this data-only and DOM-free: maps, simulation, and rendering all read it.
export interface EnemyRegistryEntry {
  readonly symbol: string;
  readonly kind: EnemyKind;
  readonly name: string;
  readonly previewColor: string;
  readonly lightColor: string;
}

export type EnemyRegistry = readonly EnemyRegistryEntry[];

export const ENEMY_REGISTRY = [
  {
    symbol: 'S',
    kind: 'sentry',
    name: 'Sentry',
    previewColor: '#f87171',
    lightColor: '#e4a2b9',
  },
  {
    symbol: 'R',
    kind: 'roamer',
    name: 'Roamer',
    previewColor: '#f0b45b',
    lightColor: '#ffd79a',
  },
  {
    symbol: 'B',
    kind: 'bruiser',
    name: 'Bruiser',
    previewColor: '#c86b9e',
    lightColor: '#c77fab',
  },
  {
    symbol: 'L',
    kind: 'lobber',
    name: 'Lobber',
    previewColor: '#59cfc0',
    lightColor: '#9be4da',
  },
  {
    symbol: 'M',
    kind: 'prankster',
    name: 'Prankster',
    previewColor: '#a985e8',
    lightColor: '#c9aef1',
  },
] as const satisfies EnemyRegistry;

export function allEnemySymbols(registry: EnemyRegistry): string {
  return registry.map((entry) => `${entry.symbol}${entry.symbol.toLowerCase()}`).join('');
}

export function isCoopOnlySymbol(symbol: string): boolean {
  return symbol !== symbol.toUpperCase();
}

export function enemyEntryForSymbol(
  registry: EnemyRegistry,
  symbol: string,
): EnemyRegistryEntry | undefined {
  return registry.find((entry) => entry.symbol === symbol.toUpperCase());
}

export function enemyEntryForKind(
  registry: EnemyRegistry,
  kind: EnemyKind,
): EnemyRegistryEntry | undefined {
  return registry.find((entry) => entry.kind === kind);
}
