import { describe, expect, it } from 'vitest';

import { enemyIconMarkup } from '../../src/presentation/unit-icons';
import { ENEMY_REGISTRY } from '../../src/sim/enemy-registry';

describe('enemy icon markup', () => {
  it('keeps child SVG geometry while stripping only the root size and ids', () => {
    for (const entry of ENEMY_REGISTRY) {
      const markup = enemyIconMarkup(entry.kind);
      const root = /^<svg\b[^>]*>/.exec(markup)?.[0] ?? '';

      expect(root, entry.kind).toContain('class="enemy-icon"');
      expect(root, entry.kind).toContain('aria-hidden="true"');
      expect(root, entry.kind).toContain('focusable="false"');
      expect(root, entry.kind).not.toContain('width=');
      expect(root, entry.kind).not.toContain('height=');
      expect(root, entry.kind).toContain('viewBox=');
      expect(markup, entry.kind).not.toMatch(/\sid="/);
      expect(markup, entry.kind).not.toMatch(/<script\b/i);
      expect(markup, entry.kind).not.toMatch(/\b(?:xlink:)?href=/i);
    }

    const sentry = enemyIconMarkup('sentry');
    expect(sentry).toMatch(/<rect\b[^>]*\bwidth="[^"]+"[^>]*\bheight="[^"]+"/);
    expect((sentry.match(/<rect\b/g) ?? []).length).toBeGreaterThan(0);
  });
});
