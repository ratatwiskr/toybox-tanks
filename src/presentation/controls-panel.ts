import {
  ACTION_LABELS,
  ACTION_NAMES,
  DEADZONE_MAX,
  DEADZONE_MIN,
  TRIGGER_THRESHOLD_MAX,
  TRIGGER_THRESHOLD_MIN,
  bindingLabel,
  conflictsFor,
  deviceLabel,
  isConflictingBinding,
  movementSchemeLabel,
  profileFor,
  type ActionName,
  type ControlProfiles,
  type PlayerIndex,
} from '../input/bindings';

export interface CaptureState {
  readonly player: PlayerIndex;
  readonly action: ActionName;
  readonly index: number | null;
  readonly device: 'keyboard' | 'gamepad';
}

export interface ControlsPanelState {
  readonly profiles: ControlProfiles;
  readonly player: PlayerIndex;
  readonly capture: CaptureState | null;
}

function escapeHtml(value: string): string {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

function playerName(player: PlayerIndex): string {
  return player === 0 ? 'P1' : 'P2';
}

function captureMatches(
  capture: CaptureState | null,
  player: PlayerIndex,
  action: ActionName,
  index: number | null,
): boolean {
  return (
    capture !== null &&
    capture.player === player &&
    capture.action === action &&
    capture.index === index
  );
}

function actionRowMarkup(
  state: ControlsPanelState,
  action: ActionName,
  conflicts: ReturnType<typeof conflictsFor>,
): string {
  const { profiles, player, capture } = state;
  const profile = profileFor(profiles, player);
  const bindings = profile.actions[action];
  const slots = bindings
    .map((binding, index) => {
      const device = binding.kind === 'key' ? 'keyboard' : 'gamepad';
      const capturing = captureMatches(capture, player, action, index);
      const conflict = isConflictingBinding(conflicts, player, action, index);
      const label = capturing
        ? device === 'keyboard'
          ? 'Press key…'
          : 'Press button…'
        : bindingLabel(binding);
      const testId = `binding-${String(player)}-${action}-${String(index)}`;
      return `<span class="controls-slot${conflict ? ' controls-slot--conflict' : ''}"><button type="button" class="wood-btn wood-btn-small controls-bind${capturing ? ' controls-bind--capturing' : ''}" data-action="controls-capture" data-player="${String(player)}" data-action-name="${action}" data-index="${String(index)}" data-device="${device}" data-testid="${testId}" aria-label="${escapeHtml(`${playerName(player)} ${ACTION_LABELS[action]}: ${label}${conflict ? ' (conflict)' : ''}`)}">${escapeHtml(label)}${conflict ? ' <span aria-hidden="true">⚠</span>' : ''}</button><button type="button" class="controls-remove" data-action="controls-remove" data-player="${String(player)}" data-action-name="${action}" data-index="${String(index)}" data-testid="remove-${String(player)}-${action}-${String(index)}" aria-label="${escapeHtml(`Remove ${bindingLabel(binding)} from ${playerName(player)} ${ACTION_LABELS[action]}`)}">×</button></span>`;
    })
    .join('');
  const addKey = `<button type="button" class="wood-btn wood-btn-small controls-add" data-action="controls-add" data-player="${String(player)}" data-action-name="${action}" data-device="keyboard" data-testid="add-${String(player)}-${action}-keyboard">+ Key</button>`;
  const addPad = `<button type="button" class="wood-btn wood-btn-small controls-add" data-action="controls-add" data-player="${String(player)}" data-action-name="${action}" data-device="gamepad" data-testid="add-${String(player)}-${action}-gamepad">+ Pad</button>`;
  return `<div class="controls-row controls-row--action" data-testid="controls-row-${action}"><span class="controls-label">${escapeHtml(ACTION_LABELS[action])}</span><div class="controls-slots">${slots}${addKey}${addPad}</div></div>`;
}

export function controlsPanelMarkup(state: ControlsPanelState): string {
  const { profiles, player, capture } = state;
  const profile = profileFor(profiles, player);
  const conflicts = conflictsFor(profiles);
  const uniqueMessages = [...new Set(conflicts.map((conflict) => conflict.message))];
  const conflictText =
    uniqueMessages.length === 0 ? 'No binding conflicts.' : uniqueMessages.join(' ');
  const captureNote =
    capture === null
      ? ''
      : `<p class="controls-capture-note" data-testid="controls-capture-note" role="status">${escapeHtml(
          `${capture.index === null ? 'Add' : 'Replace'} ${playerName(capture.player)} ${ACTION_LABELS[capture.action]}: press a ${capture.device === 'keyboard' ? 'key' : 'gamepad button'}, or Escape to cancel.`,
        )}</p>`;

  const tabs = ([0, 1] as const)
    .map(
      (index) =>
        `<button type="button" class="wood-btn wood-btn-small controls-tab${index === player ? ' controls-tab--active' : ''}" data-action="controls-player" data-player="${String(index)}" data-testid="controls-p${String(index + 1)}" aria-pressed="${String(index === player)}">P${String(index + 1)}</button>`,
    )
    .join('');

  const actionRows = ACTION_NAMES.map((action) => actionRowMarkup(state, action, conflicts)).join(
    '',
  );

  return `<div class="controls-panel"><div class="controls-tabs" role="group" aria-label="Player controls">${tabs}</div><p class="controls-summary${uniqueMessages.length > 0 ? ' controls-summary--conflict' : ''}" data-testid="controls-conflicts" role="status">${escapeHtml(conflictText)}</p>${captureNote}<div class="controls-group"><div class="controls-row"><span class="controls-label">Movement scheme</span><button type="button" class="wood-btn wood-btn-small" data-action="controls-scheme" data-testid="controls-scheme">${movementSchemeLabel(profile.movementScheme)}</button></div><div class="controls-row"><span class="controls-label">Input device</span><button type="button" class="wood-btn wood-btn-small" data-action="controls-device" data-testid="controls-device">${deviceLabel(profile.device)}</button></div><label class="option-row"><span>Stick deadzone</span><input type="range" min="${String(DEADZONE_MIN)}" max="${String(DEADZONE_MAX)}" step="0.01" value="${profile.moveStick.deadzone.toFixed(2)}" data-controls-deadzone="${String(player)}" data-testid="controls-deadzone" aria-label="${playerName(player)} stick deadzone"></label><label class="option-row"><span>Trigger threshold</span><input type="range" min="${String(TRIGGER_THRESHOLD_MIN)}" max="${String(TRIGGER_THRESHOLD_MAX)}" step="0.05" value="${profile.triggerThreshold.toFixed(2)}" data-controls-trigger="${String(player)}" data-testid="controls-trigger" aria-label="${playerName(player)} trigger threshold"></label><label class="option-row"><span>Swap gamepads (P1 ↔ P2)</span><input type="checkbox" data-controls-swap data-testid="controls-swap"${profiles.swapPads ? ' checked' : ''}></label></div><div class="controls-actions">${actionRows}</div><div class="controls-resets"><button type="button" class="wood-btn wood-btn-small" data-action="controls-reset" data-player="0" data-testid="controls-reset-p1">Reset P1</button><button type="button" class="wood-btn wood-btn-small" data-action="controls-reset" data-player="1" data-testid="controls-reset-p2">Reset P2</button><button type="button" class="wood-btn wood-btn-small" data-action="controls-reset" data-player="all" data-testid="controls-reset-all">Reset all</button></div></div>`;
}
