import { describe, expect, it } from 'vitest';

import { enemyIconMarkup, scopeSvgIds } from '../../src/presentation/unit-icons';
import { ENEMY_REGISTRY } from '../../src/sim/enemy-registry';

describe('enemy icon markup', () => {
  it('keeps root and child geometry, removes root size, and scopes SVG ids', () => {
    for (const entry of ENEMY_REGISTRY) {
      const markup = enemyIconMarkup(entry.kind);
      const root = /^<svg\b[^>]*>/.exec(markup)?.[0] ?? '';

      expect(root, entry.kind).toContain('class="enemy-icon"');
      expect(root, entry.kind).toContain('aria-hidden="true"');
      expect(root, entry.kind).toContain('focusable="false"');
      expect(root, entry.kind).not.toContain('width=');
      expect(root, entry.kind).not.toContain('height=');
      expect(root, entry.kind).toContain('viewBox=');
      expect(markup, entry.kind).toMatch(/\bid="icon-\d+-/);
      expect(markup, entry.kind).not.toMatch(/<script\b/i);
      expect(markup, entry.kind).not.toMatch(/\b(?:xlink:)?href=["'](?!#)/i);
    }

    const sentry = enemyIconMarkup('sentry');
    expect(sentry).toMatch(/<rect\b[^>]*\bwidth="[^"]+"[^>]*\bheight="[^"]+"/);
    expect((sentry.match(/<rect\b/g) ?? []).length).toBeGreaterThan(0);
  });

  it('gives repeated icons unique id scopes and rewrites local references', () => {
    const first = enemyIconMarkup('sentry');
    const second = enemyIconMarkup('sentry');
    const firstIds = [...first.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    const secondIds = [...second.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    expect(firstIds.length).toBeGreaterThan(0);
    expect(firstIds.every((id) => !secondIds.includes(id))).toBe(true);

    const scoped = scopeSvgIds(
      '<svg viewBox="0 0 10 10"><defs><linearGradient id="paint"/><circle id="dot"/></defs><rect fill="url(#paint)" stroke="url(#missing)"/><use href="#dot"/></svg>',
    );
    expect(scoped).toMatch(/id="icon-\d+-paint"/);
    expect(scoped).toMatch(/url\(#icon-\d+-paint\)/);
    expect(scoped).toMatch(/href="#icon-\d+-dot"/);
    expect(scoped).toContain('url(#missing)');
  });
});
