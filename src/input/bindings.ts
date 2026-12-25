import { CONFIG } from '../config';

export type MovementScheme = 'directional' | 'tank';
export type DeviceMode = 'both' | 'keyboard' | 'gamepad';
export type PlayerIndex = 0 | 1;

export type ActionName =
  'up' | 'down' | 'left' | 'right' | 'turretCCW' | 'turretCW' | 'fire' | 'alt' | 'cancel';

export const ACTION_NAMES: readonly ActionName[] = [
  'up',
  'down',
  'left',
  'right',
  'turretCCW',
  'turretCW',
  'fire',
  'alt',
  'cancel',
];

export function isActionName(value: string): value is ActionName {
  return ACTION_NAMES.some((name) => name === value);
}

export const ACTION_LABELS: Record<ActionName, string> = {
  up: 'Drive forward',
  down: 'Drive back',
  left: 'Steer / move left',
  right: 'Steer / move right',
  turretCCW: 'Turret CCW',
  turretCW: 'Turret CW',
  fire: 'Fire',
  alt: 'Mine / Alt',
  cancel: 'Cancel Mortar',
};

export type InputBinding =
  | { readonly kind: 'key'; readonly code: string }
  | { readonly kind: 'padButton'; readonly index: number };

export interface StickBinding {
  readonly xAxis: number;
  readonly yAxis: number;
  readonly invertX: boolean;
  readonly invertY: boolean;
  readonly deadzone: number;
}

export interface PlayerControlProfile {
  readonly device: DeviceMode;
  readonly movementScheme: MovementScheme;
  readonly gamepadSlot: number | null;
  readonly triggerThreshold: number;
  readonly actions: Record<ActionName, readonly InputBinding[]>;
  readonly moveStick: StickBinding;
  readonly aimStick: StickBinding;
}

export interface ControlProfiles {
  readonly version: 1;
  readonly swapPads: boolean;
  readonly p1: PlayerControlProfile;
  readonly p2: PlayerControlProfile;
}

export const CONTROL_PROFILES_KEY = 'toybox-tanks.controls';
export const CONTROL_PROFILES_VERSION = 1;
export const SYSTEM_KEYS: readonly string[] = ['Escape', 'KeyR', 'Backquote'];
export const DEADZONE_MIN = 0.05;
export const DEADZONE_MAX = 0.6;
export const TRIGGER_THRESHOLD_MIN = 0.1;
export const TRIGGER_THRESHOLD_MAX = 0.9;
export const MAX_BINDINGS_PER_ACTION = 6;
export const MAX_PAD_BUTTON_INDEX = 31;
export const MAX_AXIS_INDEX = 7;
const MAX_KEY_CODE_LENGTH = 40;

const KEY_LABELS: Record<string, string> = {
  ArrowUp: '↑',
  ArrowDown: '↓',
  ArrowLeft: '←',
  ArrowRight: '→',
  Comma: ',',
  Period: '.',
  Slash: '/',
  Semicolon: ';',
  Quote: "'",
  BracketLeft: '[',
  BracketRight: ']',
  Backslash: '\\',
  Minus: '-',
  Equal: '=',
  Backquote: '`',
  Space: 'Space',
  Enter: 'Enter',
  Tab: 'Tab',
  Backspace: 'Backspace',
  ShiftLeft: 'L Shift',
  ShiftRight: 'R Shift',
  ControlLeft: 'L Ctrl',
  ControlRight: 'R Ctrl',
  AltLeft: 'L Alt',
  AltRight: 'R Alt',
  CapsLock: 'Caps',
};

const PAD_LABELS: Record<number, string> = {
  0: 'A',
  1: 'B',
  2: 'X',
  3: 'Y',
  4: 'LB',
  5: 'RB',
  6: 'LT',
  7: 'RT',
  8: 'Back',
  9: 'Start',
  10: 'L3',
  11: 'R3',
  12: 'D-pad ↑',
  13: 'D-pad ↓',
  14: 'D-pad ←',
  15: 'D-pad →',
};

export function bindingLabel(binding: InputBinding): string {
  if (binding.kind === 'key') {
    const mapped = KEY_LABELS[binding.code];
    if (mapped !== undefined) return mapped;
    if (binding.code.startsWith('Key') && binding.code.length === 4) {
      return binding.code.slice(3);
    }
    if (binding.code.startsWith('Digit') && binding.code.length === 6) {
      return binding.code.slice(5);
    }
    if (binding.code.startsWith('Numpad') && binding.code.length === 7) {
      return `Num ${binding.code.slice(6)}`;
    }
    return binding.code;
  }
  return PAD_LABELS[binding.index] ?? `Button ${String(binding.index)}`;
}

export function deviceLabel(device: DeviceMode): string {
  switch (device) {
    case 'both':
      return 'Both';
    case 'keyboard':
      return 'Keyboard only';
    case 'gamepad':
      return 'Gamepad only';
  }
}

export function movementSchemeLabel(scheme: MovementScheme): string {
  return scheme === 'tank' ? 'Tank' : 'Directional';
}

function defaultStick(xAxis: number, yAxis: number): StickBinding {
  return {
    xAxis,
    yAxis,
    invertX: false,
    invertY: false,
    deadzone: CONFIG.stickDeadzone,
  };
}

function defaultActions(player: PlayerIndex): Record<ActionName, InputBinding[]> {
  const keys: Record<ActionName, string> =
    player === 0
      ? {
          up: 'KeyW',
          down: 'KeyS',
          left: 'KeyA',
          right: 'KeyD',
          turretCCW: 'KeyQ',
          turretCW: 'KeyE',
          fire: 'KeyF',
          alt: 'KeyG',
          cancel: 'KeyC',
        }
      : {
          up: 'ArrowUp',
          down: 'ArrowDown',
          left: 'ArrowLeft',
          right: 'ArrowRight',
          turretCCW: 'Comma',
          turretCW: 'Period',
          fire: 'Enter',
          alt: 'Slash',
          cancel: 'ShiftRight',
        };
  const actions = {} as Record<ActionName, InputBinding[]>;
  for (const action of ACTION_NAMES) {
    actions[action] = [{ kind: 'key', code: keys[action] }];
  }
  actions.fire.push({ kind: 'padButton', index: 0 }, { kind: 'padButton', index: 7 });
  actions.alt.push({ kind: 'padButton', index: 2 });
  actions.cancel.push({ kind: 'padButton', index: 1 }, { kind: 'padButton', index: 6 });
  return actions;
}

export function defaultPlayerProfile(player: PlayerIndex): PlayerControlProfile {
  return {
    device: 'both',
    movementScheme: 'directional',
    gamepadSlot: null,
    triggerThreshold: 0.3,
    actions: defaultActions(player),
    moveStick: defaultStick(0, 1),
    aimStick: defaultStick(2, 3),
  };
}

export function defaultControlProfiles(): ControlProfiles {
  return {
    version: CONTROL_PROFILES_VERSION,
    swapPads: false,
    p1: defaultPlayerProfile(0),
    p2: defaultPlayerProfile(1),
  };
}

export function profileFor(profiles: ControlProfiles, player: PlayerIndex): PlayerControlProfile {
  return player === 0 ? profiles.p1 : profiles.p2;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isKeyCode(value: unknown): value is string {
  return (
    typeof value === 'string' &&
    value.length > 0 &&
    value.length <= MAX_KEY_CODE_LENGTH &&
    /^[A-Za-z0-9]+$/.test(value)
  );
}

function isPadIndex(value: unknown): value is number {
  return (
    typeof value === 'number' &&
    Number.isInteger(value) &&
    value >= 0 &&
    value <= MAX_PAD_BUTTON_INDEX
  );
}

function clampNumber(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function cleanBinding(value: unknown): InputBinding | null {
  if (!isRecord(value)) return null;
  if (value.kind === 'key' && isKeyCode(value.code)) {
    return { kind: 'key', code: value.code };
  }
  if (value.kind === 'padButton' && isPadIndex(value.index)) {
    return { kind: 'padButton', index: value.index };
  }
  return null;
}

function sameBinding(a: InputBinding, b: InputBinding): boolean {
  if (a.kind === 'key' && b.kind === 'key') return a.code === b.code;
  if (a.kind === 'padButton' && b.kind === 'padButton') return a.index === b.index;
  return false;
}

export function dedupeBindings(bindings: readonly InputBinding[]): InputBinding[] {
  const result: InputBinding[] = [];
  for (const binding of bindings) {
    if (!result.some((existing) => sameBinding(existing, binding))) {
      result.push(binding);
    }
  }
  return result;
}

function normalizeBindings(value: unknown, fallback: readonly InputBinding[]): InputBinding[] {
  if (!Array.isArray(value)) return dedupeBindings(fallback);
  const cleaned = dedupeBindings(
    value
      .map(cleanBinding)
      .filter((binding): binding is InputBinding => binding !== null)
      .slice(0, MAX_BINDINGS_PER_ACTION),
  );
  if (cleaned.length === 0 && value.length > 0) return dedupeBindings(fallback);
  return cleaned;
}

function normalizeStick(value: unknown, fallback: StickBinding): StickBinding {
  const raw = isRecord(value) ? value : {};
  const axis = (input: unknown, def: number): number =>
    typeof input === 'number' && Number.isInteger(input) && input >= 0 && input <= MAX_AXIS_INDEX
      ? input
      : def;
  return {
    xAxis: axis(raw.xAxis, fallback.xAxis),
    yAxis: axis(raw.yAxis, fallback.yAxis),
    invertX: typeof raw.invertX === 'boolean' ? raw.invertX : fallback.invertX,
    invertY: typeof raw.invertY === 'boolean' ? raw.invertY : fallback.invertY,
    deadzone: clampNumber(raw.deadzone, fallback.deadzone, DEADZONE_MIN, DEADZONE_MAX),
  };
}

function normalizeProfile(value: unknown, fallback: PlayerControlProfile): PlayerControlProfile {
  const raw = isRecord(value) ? value : {};
  const device: DeviceMode =
    raw.device === 'both' || raw.device === 'keyboard' || raw.device === 'gamepad'
      ? raw.device
      : fallback.device;
  const movementScheme: MovementScheme =
    raw.movementScheme === 'directional' || raw.movementScheme === 'tank'
      ? raw.movementScheme
      : fallback.movementScheme;
  const gamepadSlot =
    raw.gamepadSlot === 0 || raw.gamepadSlot === 1
      ? raw.gamepadSlot
      : raw.gamepadSlot === null
        ? null
        : fallback.gamepadSlot;
  const rawActions = isRecord(raw.actions) ? raw.actions : {};
  const actions = {} as Record<ActionName, readonly InputBinding[]>;
  for (const action of ACTION_NAMES) {
    actions[action] = normalizeBindings(rawActions[action], fallback.actions[action]);
  }
  return {
    device,
    movementScheme,
    gamepadSlot,
    triggerThreshold: clampNumber(
      raw.triggerThreshold,
      fallback.triggerThreshold,
      TRIGGER_THRESHOLD_MIN,
      TRIGGER_THRESHOLD_MAX,
    ),
    actions,
    moveStick: normalizeStick(raw.moveStick, fallback.moveStick),
    aimStick: normalizeStick(raw.aimStick, fallback.aimStick),
  };
}

export function normalizeControlProfiles(value: unknown): ControlProfiles {
  const defaults = defaultControlProfiles();
  const raw = isRecord(value) ? value : {};
  return {
    version: CONTROL_PROFILES_VERSION,
    swapPads: typeof raw.swapPads === 'boolean' ? raw.swapPads : defaults.swapPads,
    p1: normalizeProfile(raw.p1, defaults.p1),
    p2: normalizeProfile(raw.p2, defaults.p2),
  };
}

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

function browserStorage(): StorageLike | null {
  try {
    return typeof localStorage === 'undefined' ? null : localStorage;
  } catch {
    // Storage can throw in locked-down browser modes.
    return null;
  }
}

export function loadControlProfiles(
  storage: StorageLike | null = browserStorage(),
): ControlProfiles {
  try {
    const raw = storage?.getItem(CONTROL_PROFILES_KEY) ?? null;
    if (raw === null) return defaultControlProfiles();
    return normalizeControlProfiles(JSON.parse(raw) as unknown);
  } catch {
    // Corrupt or unreadable storage falls back to the defaults.
    return defaultControlProfiles();
  }
}

export function saveControlProfiles(
  profiles: ControlProfiles,
  storage: StorageLike | null = browserStorage(),
): void {
  try {
    storage?.setItem(CONTROL_PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // Best-effort persistence; gameplay still works without storage.
  }
}

export function withPlayerProfile(
  profiles: ControlProfiles,
  player: PlayerIndex,
  next: PlayerControlProfile,
): ControlProfiles {
  return player === 0 ? { ...profiles, p1: next } : { ...profiles, p2: next };
}

export function withProfileField(
  profiles: ControlProfiles,
  player: PlayerIndex,
  update: (profile: PlayerControlProfile) => PlayerControlProfile,
): ControlProfiles {
  return withPlayerProfile(profiles, player, update(profileFor(profiles, player)));
}

export function setActionBinding(
  profiles: ControlProfiles,
  player: PlayerIndex,
  action: ActionName,
  binding: InputBinding,
  replaceIndex: number | null,
): ControlProfiles {
  return withProfileField(profiles, player, (profile) => {
    const current = [...profile.actions[action]];
    if (replaceIndex !== null && replaceIndex >= 0 && replaceIndex < current.length) {
      current[replaceIndex] = binding;
    } else {
      if (current.some((existing) => sameBinding(existing, binding))) {
        return profile;
      }
      if (current.length >= MAX_BINDINGS_PER_ACTION) {
        return profile;
      }
      current.push(binding);
    }
    return {
      ...profile,
      actions: { ...profile.actions, [action]: dedupeBindings(current) },
    };
  });
}

export function removeActionBinding(
  profiles: ControlProfiles,
  player: PlayerIndex,
  action: ActionName,
  index: number,
): ControlProfiles {
  return withProfileField(profiles, player, (profile) => {
    const current = [...profile.actions[action]];
    if (index < 0 || index >= current.length) return profile;
    current.splice(index, 1);
    return { ...profile, actions: { ...profile.actions, [action]: current } };
  });
}

export function cycleDevice(device: DeviceMode): DeviceMode {
  if (device === 'both') return 'keyboard';
  if (device === 'keyboard') return 'gamepad';
  return 'both';
}

export function cycleMovementScheme(scheme: MovementScheme): MovementScheme {
  return scheme === 'tank' ? 'directional' : 'tank';
}

export function setProfileDeadzone(
  profiles: ControlProfiles,
  player: PlayerIndex,
  value: number,
): ControlProfiles {
  const deadzone = clampNumber(value, CONFIG.stickDeadzone, DEADZONE_MIN, DEADZONE_MAX);
  return withProfileField(profiles, player, (profile) => ({
    ...profile,
    moveStick: { ...profile.moveStick, deadzone },
    aimStick: { ...profile.aimStick, deadzone },
  }));
}

export function setProfileTriggerThreshold(
  profiles: ControlProfiles,
  player: PlayerIndex,
  value: number,
): ControlProfiles {
  const triggerThreshold = clampNumber(value, 0.3, TRIGGER_THRESHOLD_MIN, TRIGGER_THRESHOLD_MAX);
  return withProfileField(profiles, player, (profile) => ({ ...profile, triggerThreshold }));
}

export function resetPlayerControls(
  profiles: ControlProfiles,
  player: PlayerIndex,
): ControlProfiles {
  return withPlayerProfile(profiles, player, defaultPlayerProfile(player));
}

export function resetAllControls(): ControlProfiles {
  return defaultControlProfiles();
}

export interface BindingConflict {
  readonly player: PlayerIndex;
  readonly action: ActionName;
  readonly index: number;
  readonly message: string;
}

function playerName(player: PlayerIndex): string {
  return player === 0 ? 'P1' : 'P2';
}

export function conflictsFor(profiles: ControlProfiles): BindingConflict[] {
  const conflicts: BindingConflict[] = [];
  const owners = new Map<
    string,
    { player: PlayerIndex; action: ActionName; index: number; binding: InputBinding }[]
  >();
  for (const player of [0, 1] as const) {
    const profile = profileFor(profiles, player);
    for (const action of ACTION_NAMES) {
      profile.actions[action].forEach((binding, index) => {
        // Keys share one keyboard across players; pad buttons belong to the
        // player's own controller unless two players share one pad slot.
        const key =
          binding.kind === 'key'
            ? `key:${binding.code}`
            : `pad:${String(player)}:${String(binding.index)}`;
        const list = owners.get(key) ?? [];
        list.push({ player, action, index, binding });
        owners.set(key, list);
      });
    }
  }
  for (const [, list] of owners) {
    if (list.length < 2) continue;
    for (const owner of list) {
      const others = list.filter((entry) => entry !== owner);
      if (others.length === 0) continue;
      const label = bindingLabel(owner.binding);
      const targets = others
        .map((other) => `${playerName(other.player)} ${ACTION_LABELS[other.action]}`)
        .join(', ');
      conflicts.push({
        player: owner.player,
        action: owner.action,
        index: owner.index,
        message: `${playerName(owner.player)} ${ACTION_LABELS[owner.action]} shares ${label} with ${targets}.`,
      });
    }
  }
  for (const player of [0, 1] as const) {
    const profile = profileFor(profiles, player);
    for (const action of ACTION_NAMES) {
      profile.actions[action].forEach((binding, index) => {
        if (binding.kind !== 'key' || !SYSTEM_KEYS.includes(binding.code)) return;
        conflicts.push({
          player,
          action,
          index,
          message: `${playerName(player)} ${ACTION_LABELS[action]} uses reserved system key ${bindingLabel(binding)}.`,
        });
      });
    }
  }
  return conflicts;
}

export function isConflictingBinding(
  conflicts: readonly BindingConflict[],
  player: PlayerIndex,
  action: ActionName,
  index: number,
): boolean {
  return conflicts.some(
    (conflict) =>
      conflict.player === player && conflict.action === action && conflict.index === index,
  );
}

export function firstKeyLabel(profile: PlayerControlProfile, action: ActionName): string {
  const binding = profile.actions[action].find((item) => item.kind === 'key');
  return binding === undefined ? '' : bindingLabel(binding);
}

export function keyboardHint(profile: PlayerControlProfile): string {
  const up = firstKeyLabel(profile, 'up');
  const down = firstKeyLabel(profile, 'down');
  const left = firstKeyLabel(profile, 'left');
  const right = firstKeyLabel(profile, 'right');
  const move =
    up === 'W' && left === 'A' && down === 'S' && right === 'D'
      ? 'WASD'
      : up === '↑' && left === '←' && down === '↓' && right === '→'
        ? 'Arrows'
        : [up, left, down, right].filter((label) => label !== '').join('') || '—';
  const ccw = firstKeyLabel(profile, 'turretCCW');
  const cw = firstKeyLabel(profile, 'turretCW');
  const turn = ccw === '' && cw === '' ? '—' : `${ccw === '' ? '—' : ccw}/${cw === '' ? '—' : cw}`;
  const fire = firstKeyLabel(profile, 'fire') || '—';
  return `${move} · ${turn} · ${fire}`;
}
