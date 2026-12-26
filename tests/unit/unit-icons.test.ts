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
      expect(markup, entry.kind).toContain(`id="icon-${entry.kind}-`);
      expect(markup, entry.kind).not.toMatch(/<script\b/i);
      expect(markup, entry.kind).not.toMatch(/\b(?:xlink:)?href=["'](?!#)/i);
    }

    const sentry = enemyIconMarkup('sentry');
    expect(sentry).toMatch(/<rect\b[^>]*\bwidth="[^"]+"[^>]*\bheight="[^"]+"/);
    expect((sentry.match(/<rect\b/g) ?? []).length).toBeGreaterThan(0);
  });

  it('scopes SVG ids deterministically and rewrites local references', () => {
    const first = enemyIconMarkup('sentry');
    const second = enemyIconMarkup('sentry');
    expect(second).toBe(first);
    expect(first).toContain('id="icon-sentry-');
    expect(enemyIconMarkup('sentry', 'hud')).toContain('id="icon-hud-');
    expect(enemyIconMarkup('sentry', 'hud')).not.toBe(first);

    const scoped = scopeSvgIds(
      `<svg viewBox="0 0 10 10" data-id="keep"><defs><linearGradient id='paint'/><circle id="dot"/></defs><rect fill="url('#paint')" stroke="url(#missing)"/><use xlink:href='#dot'/></svg>`,
      'slot',
    );
    expect(scoped).toContain('data-id="keep"');
    expect(scoped).toContain("id='icon-slot-paint'");
    expect(scoped).toContain('id="icon-slot-dot"');
    expect(scoped).toContain("url('#icon-slot-paint')");
    expect(scoped).toContain("xlink:href='#icon-slot-dot'");
    expect(scoped).toContain('url(#missing)');
  });
});
