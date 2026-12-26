import { describe, expect, it } from 'vitest';

import {
  fallbackMapName,
  levelSelectMarkup,
  validRoomOrFirst,
  type LevelSelectOptions,
} from '../../src/presentation/level-select';
import { ENEMY_REGISTRY } from '../../src/sim/enemy-registry';
import {
  enemyCounts,
  HORDES,
  MAPS,
  type MapData,
  validateCampaign,
  validateHordes,
} from '../../src/sim/maps';
import { createWorld } from '../../src/sim/world';

function lastMap(): MapData {
  const map = MAPS[MAPS.length - 1];
  if (map === undefined) {
    throw new Error('Campaign map missing');
  }
  return map;
}

function markup(overrides: Partial<LevelSelectOptions> = {}): string {
  return levelSelectMarkup({
    maps: MAPS,
    mode: 'coop',
    selectedRoom: 0,
    ...overrides,
  });
}

function rowMarkup(html: string, index: number): string {
  const start = html.indexOf(`data-room="${String(index)}"`);
  if (start < 0) {
    throw new Error(`Missing row ${String(index)}`);
  }
  const end = html.indexOf('</button>', start);
  return html.slice(start, end);
}

describe('level select markup', () => {
  it('renders one selectable row per campaign room', () => {
    const html = markup();

    expect(html.match(/data-action="level"/g)).toHaveLength(MAPS.length);
    for (const [index, map] of MAPS.entries()) {
      expect(html).toContain(`data-room="${String(index)}"`);
      expect(html).toContain(map.name);
    }
    expect(html).toContain('2 player co-op');
    expect(html).toContain('Room 01: First Bounce');
    expect(html).toContain('data-action="launch"');
    expect(html).not.toContain('data-action="level-page');
    const footerStart = html.indexOf('level-select__footer');
    expect(footerStart).toBeGreaterThan(html.indexOf('levelList'));
    expect(html.slice(footerStart)).toContain('data-action="back-modes"');
  });

  it('shows the loadout chip and preview line with chassis silhouettes when supplied', () => {
    const html = markup({
      tanksLabel: 'Loadout: Striker · Mortar',
      loadout: ['striker', 'mortar'],
    });
    expect(html).toContain(
      'class="wood-btn wood-btn-small level-select__tanks" data-action="tanks"',
    );
    expect(html).toContain('Loadout: Striker · Mortar');
    expect(html).toContain('class="level-select__tanks-icons"');
    expect(html).toContain('class="level-preview__loadout"');
    expect(html.match(/class="chassis-icon"/g)?.length).toBeGreaterThanOrEqual(4);
    expect(html).toContain('fill="var(--blue)"');
    expect(html).toContain('fill="var(--orange)"');

    const without = markup();
    expect(without).not.toContain('data-action="tanks"');
    expect(without).not.toContain('Loadout:');
  });

  it('renders the co-op helper line when supplied and omits it otherwise', () => {
    expect(markup({ helperText: 'P1: Touch · P2: Gamepad 1' })).toContain(
      '<p class="level-select__helper">P1: Touch · P2: Gamepad 1</p>',
    );
    expect(markup()).not.toContain('level-select__helper');
  });

  it('uses the supplied launch label for paused loadout restarts', () => {
    expect(markup()).toContain('Roll out! <span aria-hidden="true">▶</span>');
    const restart = markup({ launchLabel: 'Restart with new tanks' });
    expect(restart).toContain('Restart with new tanks <span aria-hidden="true">▶</span>');
    expect(restart).not.toContain('Roll out!');
  });

  it('marks only the chosen row selected and clamps an out-of-range room', () => {
    const html = markup({ mode: 'solo', selectedRoom: 4 });

    expect(html).toContain('1 player');
    expect(html).toContain(`Room 05: ${MAPS[4]?.name ?? ''}`);
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1);
    expect(html).toContain('data-room="4" aria-pressed="true"');

    const clamped = markup({ mode: 'solo', selectedRoom: 99 });
    expect(clamped).toContain(`Room ${String(MAPS.length).padStart(2, '0')}: ${lastMap().name}`);
  });

  it('shows the mode-correct enemy count for every room and the preview', () => {
    for (const mode of ['solo', 'coop'] as const) {
      const html = markup({ mode });

      for (const [index, map] of MAPS.entries()) {
        const count = enemyCounts(map.grid)[mode];
        const label = `${String(count)} ${count === 1 ? 'enemy' : 'enemies'}`;

        expect(createWorld(index, mode).enemies, `${map.name} ${mode}`).toHaveLength(count);
        expect(rowMarkup(html, index), `${map.name} ${mode}`).toContain(label);
      }
    }

    expect(
      rowMarkup(
        markup({ mode: 'solo' }),
        MAPS.findIndex((m) => m.name === 'Corner Shark'),
      ),
    ).toContain('2 enemies');
    expect(
      rowMarkup(
        markup({ mode: 'coop' }),
        MAPS.findIndex((m) => m.name === 'Corner Shark'),
      ),
    ).toContain('3 enemies');
  });

  it('disables an invalid row and its launch without breaking the list', () => {
    const badIndex = 2;
    const maps = MAPS.map((map, index) =>
      index === badIndex
        ? { ...map, name: 'Broken Test Room', grid: map.grid.replace('.', '?') }
        : map,
    );
    const checks = validateCampaign(maps);

    const html = markup({ maps, checks, selectedRoom: badIndex });
    const launch = html.slice(html.indexOf('data-action="launch"'));

    expect(rowMarkup(html, badIndex)).toContain('disabled');
    expect(rowMarkup(html, badIndex)).toContain('unavailable:');
    expect(rowMarkup(html, badIndex)).toContain('Broken Test Room');
    for (const index of [0, 1, 3]) {
      expect(rowMarkup(html, index), `row ${String(index)}`).not.toContain('disabled');
    }
    expect(launch).toContain('disabled');
    expect(html).toContain('Map error:');

    const valid = markup({ maps, checks, selectedRoom: 0 });
    expect(valid.slice(valid.indexOf('data-action="launch"'))).not.toContain('disabled');
  });

  it('falls back from an invalid preferred room to the first valid room', () => {
    const source = MAPS[0];
    if (source === undefined) {
      throw new Error('Campaign map missing');
    }
    const broken: MapData = {
      ...source,
      name: 'Broken Test Room',
      grid: source.grid.replace('.', '?'),
    };
    const maps = MAPS.slice(0, 3).map((map, index) => (index === 0 ? broken : map));
    const checks = validateCampaign(maps);

    expect(validRoomOrFirst(checks, 0)).toBe(1);
    expect(validRoomOrFirst(checks, 2)).toBe(2);
    expect(validRoomOrFirst(validateCampaign([broken]), 0)).toBe(0);
  });

  it('draws walls, cork, player spawns, and enemies in the selected preview', () => {
    const html = markup({ selectedRoom: 4 });

    expect(html).toContain('viewBox="0 0 22 11"');
    expect(html).toContain('fill="#e2c38f"');
    expect(html).toContain('fill="#c59563"');
    expect(html).toContain('fill="#4ade80"');
    expect(html).toContain('fill="#f87171"');
  });

  it('draws rubber bumpers in the selected preview', () => {
    const index = MAPS.findIndex((map) => map.name === 'Bumper Pinball');
    const map = MAPS[index];
    if (map === undefined) {
      throw new Error('Missing Bumper Pinball map');
    }
    const count = (map.grid.match(/O/g) ?? []).length;
    const html = markup({ selectedRoom: index });

    expect(html.match(/fill="#ec4899"/g)).toHaveLength(count);
    expect(html).toContain('stroke="#831843"');
    expect(html).toContain('fill="#fde047"');
  });

  it('uses kind-specific preview colors and smaller co-op-only markers', () => {
    const previewAt = (name: string): string => {
      const index = MAPS.findIndex((map) => map.name === name);
      if (index < 0) {
        throw new Error(`Missing map: ${name}`);
      }
      return markup({ selectedRoom: index });
    };

    expect(previewAt('Roaming Patrol')).toContain('fill="#f0b45b"');
    expect(previewAt('Corner Shark')).toContain('fill="#c86b9e"');
    expect(previewAt('Confetti Cannons')).toContain('fill="#59cfc0"');
    expect(previewAt('Prank Alley')).toContain('fill="#a985e8"');
    // Lowercase co-op-only enemies use the same kind color at a smaller radius.
    expect(previewAt('Corner Shark')).toContain('r="0.24"');
    expect(previewAt('Prank Alley')).toContain('4 enemies');
  });

  it('renders horde arena pickers with gate metadata and disables invalid arenas', () => {
    const html = markup({
      maps: HORDES,
      checks: validateHordes(HORDES),
      runKind: 'horde',
      selectedRoom: 1,
    });
    expect(html.match(/data-action="level"/g)).toHaveLength(HORDES.length);
    expect(html).toContain('Horde · 2 player co-op');
    expect(html).toContain('Arena 02: Cork Ring');
    expect(html).toContain('Horde co-op');
    expect(html).toContain('2 gates · endless waves');
    expect(html).toContain('aria-label="Horde arenas"');
    expect(html).not.toContain('Room 01');
    expect(rowMarkup(html, 1)).toContain('2 gates');

    const solo = markup({
      maps: HORDES,
      checks: validateHordes(HORDES),
      runKind: 'horde',
      mode: 'solo',
    });
    expect(solo).toContain('Horde · 1 player');
    expect(solo).toContain('Horde solo');

    const broken = HORDES.map((arena, index) =>
      index === 0 ? { ...arena, grid: arena.grid.replace('.', '?') } : arena,
    );
    const brokenChecks = validateHordes(broken);
    const invalid = markup({
      maps: broken,
      checks: brokenChecks,
      runKind: 'horde',
      selectedRoom: 0,
    });
    expect(rowMarkup(invalid, 0)).toContain('disabled');
    expect(invalid).toContain('Map error:');
  });

  it('shows the enemy legend in horde previews and not in campaign previews', () => {
    const horde = markup({
      maps: HORDES,
      checks: validateHordes(HORDES),
      runKind: 'horde',
      selectedRoom: 0,
    });
    expect(horde).toContain('class="level-preview__legend"');
    expect(horde.match(/class="level-preview__legend-item"/g)).toHaveLength(ENEMY_REGISTRY.length);
    for (const entry of ENEMY_REGISTRY) {
      expect(horde).toContain(`data-kind="${entry.kind}"`);
      expect(horde).toContain(entry.name);
    }
    expect(horde).toContain('enemy-icon');

    expect(markup()).not.toContain('level-preview__legend');
  });

  it('names unnamed fallbacks as Room for campaign and Arena for horde', () => {
    expect(fallbackMapName('campaign', 0)).toBe('Room 1');
    expect(fallbackMapName('campaign', 4)).toBe('Room 5');
    expect(fallbackMapName('horde', 0)).toBe('Arena 1');
    expect(fallbackMapName('horde', 2)).toBe('Arena 3');
  });

  it('escapes authored names and hints before inserting them into the markup', () => {
    const source = MAPS[0];
    if (source === undefined) {
      throw new Error('Campaign map missing');
    }
    const hostile: MapData = {
      ...source,
      name: '<Cork & Keep>',
      hint: '"bank" <shot>',
    };

    const html = markup({ maps: [hostile] });

    expect(html).toContain('&lt;Cork &amp; Keep&gt;');
    expect(html).toContain('&quot;bank&quot; &lt;shot&gt;');
    expect(html).not.toContain('<Cork & Keep>');
  });
});
