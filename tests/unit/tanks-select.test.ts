import { describe, expect, it } from 'vitest';

import {
  tanksLabel,
  tanksPrimaryAction,
  tanksSelectMarkup,
} from '../../src/presentation/tanks-select';

function card(html: string, player: number, chassis: string): string {
  const re = new RegExp(`<button[^>]*data-player="${player}"[^>]*data-chassis="${chassis}"[^>]*>`);
  const m = html.match(re);
  return m?.[0] ?? '';
}

function cardBody(html: string, player: number, chassis: string): string {
  const marker = `data-action="tank-pick" data-player="${String(player)}" data-chassis="${chassis}"`;
  const start = html.indexOf(marker);
  if (start < 0) return '';
  const end = html.indexOf('</button>', start);
  return html.slice(start, end);
}

describe('tanks select markup', () => {
  it('renders both player rows in coop with selected radio states', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['striker', 'mortar'] });
    expect(html).toContain('data-action="tank-pick"');
    expect(html).toContain('data-player="0"');
    expect(html).toContain('data-player="1"');
    expect(html).toContain('role="radiogroup"');
    expect(html.match(/role="radio"/g)?.length).toBe(8);
    expect(card(html, 0, 'striker')).toContain('aria-checked="true"');
    expect(card(html, 0, 'mortar')).toContain('aria-checked="false"');
    expect(card(html, 0, 'bulwark')).toContain('aria-checked="false"');
    expect(card(html, 0, 'decoy')).toContain('aria-checked="false"');
    expect(card(html, 1, 'mortar')).toContain('aria-checked="true"');
    expect(card(html, 1, 'striker')).toContain('aria-checked="false"');
    expect(card(html, 1, 'bulwark')).toContain('aria-checked="false"');
    expect(card(html, 1, 'decoy')).toContain('aria-checked="false"');
  });

  it('hides P2 row in solo', () => {
    const html = tanksSelectMarkup({ mode: 'solo', loadout: ['mortar', 'striker'] });
    expect(html).toContain('data-player="0"');
    expect(html).not.toContain('data-player="1"');
    expect(html.match(/role="radio"/g)?.length).toBe(4);
  });

  it('allows duplicate chassis labels', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['mortar', 'mortar'] });
    expect(card(html, 0, 'mortar')).toContain('aria-checked="true"');
    expect(card(html, 1, 'mortar')).toContain('aria-checked="true"');
  });

  it('includes descriptions, concise stats, and Done and Back actions', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['striker', 'striker'] });
    expect(html).toContain('Fast direct fire');
    expect(html).toContain('Lobs over walls');
    expect(html).toContain('Front bumper deflects one shell, then recharges. Shots do not bounce.');
    expect(html).toContain('1 wall bounce · 1 mine');
    expect(html).toContain('Lobs over walls · 1.8 s lob');
    expect(html).toContain('No wall bounce · 3.5 s bumper');
    expect(html).toContain('Decoy');
    expect(html).toContain('Fast and unarmed. Enemies aim at it.');
    expect(html).toContain('No weapons · no turret · fastest');
    expect(html).toContain('tank-card__stats');
    expect(html).toContain('tanks-select__scroll');
    expect(html).toContain('data-action="tanks-done">Done</button>');
    expect(html).toContain('data-action="tanks-back">Back</button>');
    expect(html.indexOf('tanks-select__actions')).toBeGreaterThan(
      html.indexOf('tanks-select__rows'),
    );
  });

  it('mentions mines only on Striker', () => {
    const html = tanksSelectMarkup({ mode: 'coop', loadout: ['striker', 'striker'] });
    expect(cardBody(html, 0, 'striker')).toContain('1 mine');
    for (const chassis of ['mortar', 'bulwark', 'decoy']) {
      expect(cardBody(html, 0, chassis), chassis).not.toMatch(/mine/i);
    }
  });

  it('switches the primary action when the loadout changes mid-room', () => {
    expect(tanksPrimaryAction(false)).toEqual({ action: 'tanks-done', label: 'Done' });
    expect(tanksPrimaryAction(true)).toEqual({
      action: 'tanks-restart',
      label: 'Restart with new tanks',
    });

    const normal = tanksSelectMarkup({ mode: 'coop', loadout: ['striker', 'striker'] });
    expect(normal).not.toContain('Restart with new tanks');
    expect(normal).not.toContain('data-action="tanks-restart"');

    const changed = tanksSelectMarkup({
      mode: 'coop',
      loadout: ['striker', 'mortar'],
      midRoomChanged: true,
    });
    expect(changed).toContain('data-action="tanks-restart">Restart with new tanks</button>');
    expect(changed).toContain('data-action="tanks-done">Done</button>');
    expect(changed).toContain('Restart room to use new tanks.');
    expect(normal).toContain('Pick for the next room. Changes apply on restart or next launch.');
  });

  it('renders the co-op helper line when supplied', () => {
    const html = tanksSelectMarkup({
      mode: 'coop',
      loadout: ['striker', 'striker'],
      helperText: 'P1: Touch · P2: Gamepad 1',
    });
    expect(html).toContain('<p class="tanks-select__helper">P1: Touch · P2: Gamepad 1</p>');
    expect(tanksSelectMarkup({ mode: 'solo', loadout: ['striker', 'striker'] })).not.toContain(
      'tanks-select__helper',
    );
  });

  it('formats loadout labels for toolbar/preview', () => {
    expect(tanksLabel(['striker', 'mortar'], 'coop')).toBe('Loadout: Striker · Mortar');
    expect(tanksLabel(['striker', 'mortar'], 'solo')).toBe('Loadout: Striker');
    expect(tanksLabel(['mortar', 'mortar'], 'coop')).toBe('Loadout: Mortar · Mortar');
    expect(tanksLabel(['bulwark', 'striker'], 'coop')).toBe('Loadout: Bulwark · Striker');
    expect(tanksLabel(['bulwark', 'bulwark'], 'solo')).toBe('Loadout: Bulwark');
    expect(tanksLabel(['decoy', 'striker'], 'coop')).toBe('Loadout: Decoy · Striker');
    expect(tanksLabel(['decoy', 'bulwark'], 'solo')).toBe('Loadout: Decoy');
  });
});
