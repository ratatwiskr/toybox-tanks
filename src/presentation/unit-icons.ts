import { CHASSIS, type ChassisId } from '../sim/chassis';
import type { EnemyKind } from '../sim/types';
import { rawSvgSource } from '../render/themes';

// P1/P2 accents come from the CSS custom properties in styles.css so the
// palette has one owner.
export const PLAYER_COLORS = ['var(--blue)', 'var(--orange)'] as const;

const ENEMY_ICON_IDS: Record<EnemyKind, string> = {
  sentry: 'tank-sentry',
  roamer: 'tank-roamer',
  bruiser: 'tank-bruiser',
  lobber: 'tank-lobber',
  prankster: 'tank-prankster',
};

let iconSequence = 0;

/**
 * Gives each inline icon its own id scope so gradients and `<use>` references
 * in themed SVGs keep working when the same icon appears more than once.
 */
export function scopeSvgIds(source: string): string {
  const ids = new Set<string>();
  for (const match of source.matchAll(/\bid="([^"]+)"/g)) {
    const id = match[1];
    if (id !== undefined) {
      ids.add(id);
    }
  }
  if (ids.size === 0) {
    return source;
  }
  iconSequence += 1;
  const prefix = `icon-${String(iconSequence)}-`;
  let scoped = source.replace(/\bid="([^"]+)"/g, (_match, id: string) => `id="${prefix}${id}"`);
  for (const id of ids) {
    scoped = scoped
      .split(`url(#${id})`)
      .join(`url(#${prefix}${id})`)
      .replaceAll(`href="#${id}"`, `href="#${prefix}${id}"`);
  }
  return scoped;
}

/** Inline enemy vehicle SVG scoped so repeated icons stay unique. */
export function enemyIconMarkup(kind: EnemyKind): string {
  const source = rawSvgSource(ENEMY_ICON_IDS[kind]);
  if (source === undefined) {
    return '';
  }
  return scopeSvgIds(source).replace(/<svg\b[^>]*>/, (tag) =>
    tag
      .replace(/<svg\b/, '<svg class="enemy-icon" aria-hidden="true" focusable="false"')
      // Keep child geometry width/height; only the root icon is CSS-sized.
      .replace(/\s(width|height)="[^"]*"/g, ''),
  );
}

/** Tiny inline chassis silhouette; decorative only. */
export function chassisSilhouette(
  id: ChassisId,
  color: string,
  className = 'tank-card__icon',
): string {
  const barrel = !CHASSIS[id].armed
    ? ''
    : id === 'mortar'
      ? `<rect x="17" y="5" width="6" height="10" rx="1.5" fill="${color}" stroke="#1f2937" stroke-width="1"/>`
      : `<rect x="18" y="2" width="4" height="13" rx="1" fill="${color}" stroke="#1f2937" stroke-width="1"/>`;
  const shield =
    id === 'bulwark'
      ? `<rect x="4" y="8" width="32" height="6" rx="3" fill="${color}" stroke="#1f2937" stroke-width="1.2"/>`
      : '';
  return `<svg class="${className}" viewBox="0 0 40 32" width="40" height="32" aria-hidden="true" focusable="false"><rect x="6" y="12" width="28" height="14" rx="5" fill="${color}" stroke="#1f2937" stroke-width="1.2"/><circle cx="20" cy="17" r="6" fill="${color}" stroke="#1f2937" stroke-width="1.2"/>${barrel}${shield}</svg>`;
}
