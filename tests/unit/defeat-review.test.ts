import { describe, expect, it } from 'vitest';

import { defeatReviewMarkup, defeatReviewModel } from '../../src/presentation/defeat-review';
import type { HordeStats } from '../../src/sim/types';

const hordeStats: HordeStats = {
  wavesReached: 4,
  wavesCleared: 3,
  enemiesDestroyed: 8,
  playerDowns: 2,
  waveRevives: 1,
  time: 65.4,
  killsByKind: { sentry: 1, roamer: 4, bruiser: 1, lobber: 2, prankster: 0 },
  playerKills: [5, 3],
  downsByPlayer: [1, 1],
};

describe('defeat review presentation', () => {
  it('shows campaign defeat info with retry and details actions', () => {
    const coop = defeatReviewModel({
      runKind: 'campaign',
      mode: 'coop',
      stats: null,
      newBest: false,
    });
    expect(coop.title).toBe('A tiny setback');
    expect(coop.summary).toBe('Both tanks are disabled.');
    expect(coop.hint).toContain('Field frozen for review.');
    expect(coop.detailsLabel).toBe('Details');
    expect(coop.badge).toBeNull();
    expect(
      defeatReviewModel({ runKind: 'campaign', mode: 'solo', stats: null, newBest: false }).summary,
    ).toBe('Your tank is disabled.');

    const markup = defeatReviewMarkup({
      runKind: 'campaign',
      mode: 'coop',
      stats: null,
      newBest: false,
    });
    expect(markup).toContain('data-action="retry"');
    expect(markup).toContain('data-action="defeat-details"');
    expect(markup).toContain('data-testid="defeat-details"');
    expect(markup).toContain('Retry (R)');
    expect(markup).toContain('>Details<');
    expect(markup).not.toContain('New session best');
  });

  it('shows horde run stats and a new-best badge before the full summary', () => {
    const model = defeatReviewModel({
      runKind: 'horde',
      mode: 'coop',
      stats: hordeStats,
      newBest: true,
    });
    expect(model.title).toBe('Horde run over');
    expect(model.summary).toBe('Wave 4 reached · 8 eliminations · 01:05');
    expect(model.hint).toContain('Field frozen for review.');
    expect(model.hint).toContain('open the summary');
    expect(model.detailsLabel).toBe('Summary');
    expect(model.badge).toBe('New session best');

    const markup = defeatReviewMarkup({
      runKind: 'horde',
      mode: 'coop',
      stats: hordeStats,
      newBest: true,
    });
    expect(markup).toContain('New session best');
    expect(markup).toContain('>Summary<');
    expect(markup).toContain('Retry (R)');
  });

  it('omits the new-best badge when the session best was not beaten', () => {
    const model = defeatReviewModel({
      runKind: 'horde',
      mode: 'solo',
      stats: hordeStats,
      newBest: false,
    });
    expect(model.summary).toBe('Wave 4 reached · 8 eliminations · 01:05');
    expect(model.badge).toBeNull();
    expect(
      defeatReviewMarkup({ runKind: 'horde', mode: 'solo', stats: hordeStats, newBest: false }),
    ).not.toContain('New session best');
  });
});
