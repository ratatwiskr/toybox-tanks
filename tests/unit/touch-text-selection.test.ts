import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

function rules(css: string): readonly { readonly selector: string; readonly body: string }[] {
  const withoutComments = css.replace(/\/\*[\s\S]*?\*\//g, '');
  const found: { selector: string; body: string }[] = [];
  for (const match of withoutComments.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    const selector = match[1];
    const body = match[2];
    if (selector === undefined || body === undefined) continue;
    found.push({ selector: selector.trim(), body });
  }
  return found;
}

function makeTextUnselectable(css: string, target: string): boolean {
  return rules(css).some(
    (rule) =>
      rule.selector.includes(target) &&
      /(?:^|[;\s])user-select:\s*none\s*(?:;|$)/.test(rule.body) &&
      /(?:^|[;\s])-webkit-user-select:\s*none\s*(?:;|$)/.test(rule.body),
  );
}

describe('touch control text selection', () => {
  const mobileCss = readFileSync(new URL('../../src/mobile.css', import.meta.url), 'utf8');

  const stylesCss = readFileSync(new URL('../../src/styles.css', import.meta.url), 'utf8');

  it('makes the touch control layer and its labels unselectable', () => {
    expect(makeTextUnselectable(mobileCss, '.touch-controls')).toBe(true);
  });

  it('makes the landscape rotate hint unselectable', () => {
    expect(makeTextUnselectable(mobileCss, '.rotate-hint')).toBe(true);
  });

  it('makes the page shell text unselectable during touch gestures', () => {
    expect(makeTextUnselectable(stylesCss, 'html')).toBe(true);
  });
});
