import type { HordeStats, Mode, RunKind } from '../sim/types';
import { formatHordeTime } from './horde-hud';

export interface DefeatReviewOptions {
  readonly runKind: RunKind;
  readonly mode: Mode;
  readonly stats: HordeStats | null;
  readonly newBest: boolean;
}

export interface DefeatReviewModel {
  readonly title: string;
  readonly summary: string;
  readonly hint: string;
  readonly detailsLabel: string;
  readonly badge: string | null;
}

export function defeatReviewModel(options: DefeatReviewOptions): DefeatReviewModel {
  if (options.runKind === 'horde') {
    const stats = options.stats;
    const summary =
      stats === null
        ? 'The run is over.'
        : `Wave ${String(stats.wavesReached)} reached · ${String(stats.enemiesDestroyed)} eliminations · ${formatHordeTime(stats.time)}`;
    return {
      title: 'Horde run over',
      summary,
      hint: 'Field frozen for review. Press R to retry, or open the summary when ready.',
      detailsLabel: 'Summary',
      badge: options.newBest ? 'New session best' : null,
    };
  }
  return {
    title: 'A tiny setback',
    summary: options.mode === 'solo' ? 'Your tank is disabled.' : 'Both tanks are disabled.',
    hint: 'Field frozen for review. Press R to retry, or open details when ready.',
    detailsLabel: 'Details',
    badge: null,
  };
}

export function defeatReviewMarkup(options: DefeatReviewOptions): string {
  const model = defeatReviewModel(options);
  const badge =
    model.badge === null ? '' : `<span class="defeat-review__badge">${model.badge}</span>`;
  return `<div class="defeat-review__info"><h2 id="defeatReviewTitle">${model.title}</h2><p class="defeat-review__summary">${model.summary}${badge}</p><p class="defeat-review__hint">${model.hint}</p></div><div class="defeat-review__actions"><button type="button" data-action="retry" class="wood-btn wood-btn-green">Retry (R)</button><button type="button" data-action="defeat-details" data-testid="defeat-details" class="wood-btn">${model.detailsLabel}</button></div>`;
}
