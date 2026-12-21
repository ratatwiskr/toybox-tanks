import { describe, expect, it } from 'vitest';

import { tanksSelectMarkup, tanksLabel } from '../../src/presentation/tanks-select';

function card(html: string, player: number, chassis: string): string {
  const re = new RegExp(`<button[^>]*data-player="${player}"[^>]*data-chassis="${chassis}"[^>]*>`);
  const m = html.match(re);
  return m?.[0] ?? '';
}

describe('tanks select markup', () => {
  it('renders both player rows in coop with selected radio states', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['striker', 'mortar'] });
    expect(html).toContain('data-action="tank-pick"');
    expect(html).toContain('data-player="0"');
    expect(html).toContain('data-player="1"');
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)?.length).toBe(6);
    expect(card(html, 0, 'striker')).toContain('aria-checked="true"');
    expect(card(html, 0, 'mortar')).toContain('aria-checked="false"');
    expect(card(html, 0, 'bulwark')).toContain('aria-checked="false"');
    expect(card(html, 1, 'mortar')).toContain('aria-checked="true"');
    expect(card(html, 1, 'striker')).toContain('aria-checked="false"');
    expect(card(html, 1, 'bulwark')).toContain('aria-checked="false"');
  });

  it('hides P2 row in solo', () => {
    const html = tanksSelectMarkup({ mode: 'solo', loadout: ['mortar', 'striker'] });
    expect(html).toContain('data-player="0"');
    expect(html).not.toContain('data-player="1"');
    expect(html.match(/role="radio"/g)?.length).toBe(3);
  });

  it('allows duplicate chassis labels', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['mortar', 'mortar'] });
    expect(card(html, 0, 'mortar')).toContain('aria-checked="true"');
    expect(card(html, 1, 'mortar')).toContain('aria-checked="true"');
  });

  it('includes descriptions and Done action', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['striker', 'striker'] });
    expect(html).toContain('Fast direct fire');
    expect(html).toContain('Lobs over walls');
    expect(html).toContain(
      'Front bumper deflects one shell, then recharges. No mines. Shots do not bounce.',
    );
    expect(html).toContain('data-action="tanks-done"');
  });

  it('formats compact labels for toolbar/preview', () => {
    expect(tanksLabel(['striker', 'mortar'], 'coop')).toBe('Tanks: Striker · Mortar');
    expect(tanksLabel(['striker', 'mortar'], 'solo')).toBe('Tank: Striker');
    expect(tanksLabel(['mortar', 'mortar'], 'coop')).toBe('Tanks: Mortar · Mortar');
    expect(tanksLabel(['bulwark', 'striker'], 'coop')).toBe('Tanks: Bulwark · Striker');
    expect(tanksLabel(['bulwark', 'bulwark'], 'solo')).toBe('Tank: Bulwark');
  });
});
