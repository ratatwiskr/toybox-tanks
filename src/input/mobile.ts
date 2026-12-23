import type { ChassisId } from '../sim/chassis';
import type { Command, GameState, Mode } from '../sim/types';
import { retainBackgroundTouchFocus } from './background-touch';
import { SLIDER_KEYS } from './slider-keys';
import {
  TOUCH_HOLD_FIRE_ENABLED_DEFAULT,
  TOUCH_HOLD_FIRE_START_DEFAULT,
  TOUCH_HOLD_FIRE_START_MAX,
  TOUCH_HOLD_FIRE_START_MIN,
  TOUCH_STICK_RADIUS,
  TouchAdapter,
  type TouchControl,
} from './touch';

const TOUCH_GUTTER_LIMIT = 120;
const TOUCH_GUTTER_MIN = 72;
const TOUCH_GUTTER_PAD = 6;
const TOUCH_STAGE_ASPECT = 16 / 9;
const TOUCH_STAGE_CHROME = 12;

export function safeAreaInset(paddingPx: number, basePad = 6): number {
  // #app padding uses max(basePad, env(safe-area-inset-*)); ignore the base pad.
  return paddingPx > basePad ? paddingPx : 0;
}

export function computeTouchGutter(
  viewportWidth: number,
  viewportHeight: number,
  insetLeft = 0,
  insetRight = 0,
): number {
  const availableWidth = Math.max(0, viewportWidth - insetLeft - insetRight);
  const availableHeight = Math.max(0, viewportHeight - TOUCH_STAGE_CHROME);
  const free =
    Math.floor((availableWidth - availableHeight * TOUCH_STAGE_ASPECT) / 2) - TOUCH_GUTTER_PAD;
  const candidate = Math.min(TOUCH_GUTTER_LIMIT, free);
  return candidate >= TOUCH_GUTTER_MIN ? candidate : 0;
}
const TOUCH_SETTINGS_KEY = 'toybox-tanks.touch';

interface TouchSettings {
  holdFire: boolean;
  holdFireStart: number;
  hintDismissed: boolean;
}

function readTouchSettings(): TouchSettings {
  const defaults: TouchSettings = {
    holdFire: TOUCH_HOLD_FIRE_ENABLED_DEFAULT,
    holdFireStart: TOUCH_HOLD_FIRE_START_DEFAULT,
    hintDismissed: false,
  };
  try {
    const raw = localStorage.getItem(TOUCH_SETTINGS_KEY);
    if (raw === null) return defaults;
    const parsed = JSON.parse(raw) as Partial<TouchSettings>;
    const holdFire = typeof parsed.holdFire === 'boolean' ? parsed.holdFire : defaults.holdFire;
    const holdFireStart =
      typeof parsed.holdFireStart === 'number' && Number.isFinite(parsed.holdFireStart)
        ? Math.min(
            TOUCH_HOLD_FIRE_START_MAX,
            Math.max(TOUCH_HOLD_FIRE_START_MIN, parsed.holdFireStart),
          )
        : defaults.holdFireStart;
    const hintDismissed =
      typeof parsed.hintDismissed === 'boolean' ? parsed.hintDismissed : defaults.hintDismissed;
    return { holdFire, holdFireStart, hintDismissed };
  } catch {
    return defaults;
  }
}

function writeTouchSettings(settings: TouchSettings): void {
  try {
    localStorage.setItem(TOUCH_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Best-effort persistence; gameplay still works without storage.
  }
}

export function gamepadMode(mode: Mode, touchP1: boolean): Mode {
  return mode === 'coop' && touchP1 ? 'solo' : mode;
}

export function gamepadSlot(index: number, mode: Mode, touchP1: boolean): number | null {
  return mode === 'coop' && touchP1 ? (index === 0 ? null : index - 1) : index;
}

export function thumbTransform(dx: number, dy: number, radius: number): string {
  const length = Math.hypot(dx, dy);
  const scale = length > radius ? radius / length : 1;
  return `translate(calc(-50% + ${String(dx * scale)}px), calc(-50% + ${String(dy * scale)}px))`;
}

export function touchHelperText(mode: Mode, touchEnabled: boolean): string {
  if (mode !== 'coop') return '';
  return touchEnabled ? 'P1: Touch · P2: Gamepad 1' : 'P1: Gamepad 1 · P2: Gamepad 2';
}

export interface HoldFireUiState {
  readonly checked: boolean;
  readonly toggleDisabled: boolean;
  readonly distanceHidden: boolean;
  readonly distanceDisabled: boolean;
}

export function holdFireUiState(playerChassis: ChassisId, enabled: boolean): HoldFireUiState {
  const forced = playerChassis === 'mortar';
  const active = forced || enabled;
  return {
    checked: active,
    toggleDisabled: forced,
    distanceHidden: !active || forced,
    distanceDisabled: !active || forced,
  };
}

export function portraitHintVisible(
  isLandscape: boolean,
  touchEnabled: boolean,
  dismissed: boolean,
): boolean {
  return touchEnabled && !isLandscape && !dismissed;
}

export function compactLayout(touchCapable: boolean, touchEnabled: boolean): boolean {
  return touchCapable || touchEnabled;
}

interface MobileHost {
  readonly app: HTMLElement;
  readonly stage: HTMLElement;
  focusGame(): void;
  onUiClick(): void;
  onSettingsChange(): void;
  onGeometryChange(): void;
}

interface Surface {
  readonly element: HTMLDivElement;
  readonly active: HTMLSpanElement;
  readonly thumb: HTMLSpanElement;
  readonly control: TouchControl;
  pointer: number | null;
  cx: number;
  cy: number;
  radius: number;
}

export interface MobileControls {
  readonly enabled: boolean;
  readonly compact: boolean;
  readonly touchCapable: boolean;
  readonly fullscreenActive: boolean;
  readonly fullscreenUnavailable: boolean;
  readonly touchInput: HTMLInputElement;
  readonly holdFireInput: HTMLInputElement;
  readonly holdFireDistanceRow: HTMLElement;
  readonly altButton: HTMLButtonElement;
  activeStickCount(): number;
  clear(): void;
  setPlayerChassis(chassis: ChassisId): void;
  toggleFullscreen(): Promise<void>;
  sync(mode: Mode, state: GameState): void;
  readCommand(fallback: Command): Command;
}

export function createMobileControls(host: MobileHost): MobileControls {
  const adapter = new TouchAdapter();
  const touchSettings = readTouchSettings();
  adapter.setHoldFireConfig(touchSettings);
  const capable = navigator.maxTouchPoints > 0 || matchMedia('(pointer: coarse)').matches;
  const landscape = matchMedia('(orientation: landscape)');
  const toggle = document.createElement('input');
  toggle.type = 'checkbox';
  toggle.id = 'touchToggle';
  toggle.checked = capable;
  toggle.title =
    'Enable touch P1; in co-op the first gamepad controls P2. Turn off for two gamepads.';
  const holdFireInput = document.createElement('input');
  holdFireInput.type = 'checkbox';
  holdFireInput.id = 'holdFireToggle';
  holdFireInput.checked = touchSettings.holdFire;
  holdFireInput.title = 'Keep firing while the aim stick is held past the hold-fire distance.';
  const holdFireDistance = document.createElement('input');
  holdFireDistance.type = 'range';
  holdFireDistance.id = 'holdFireDistance';
  holdFireDistance.min = String(TOUCH_HOLD_FIRE_START_MIN);
  holdFireDistance.max = String(TOUCH_HOLD_FIRE_START_MAX);
  holdFireDistance.step = '0.05';
  holdFireDistance.value = touchSettings.holdFireStart.toFixed(2);
  holdFireDistance.setAttribute('aria-label', 'Hold-fire distance');
  const holdFireDistanceRow = document.createElement('label');
  holdFireDistanceRow.className = 'option-row';
  holdFireDistanceRow.id = 'holdFireDistanceRow';
  const holdFireDistanceLabel = document.createElement('span');
  holdFireDistanceLabel.textContent = 'Hold-fire distance';
  holdFireDistanceRow.append(holdFireDistanceLabel, holdFireDistance);
  holdFireDistance.addEventListener('keydown', (event) => {
    if (SLIDER_KEYS.has(event.key)) {
      event.stopPropagation();
    }
  });

  const layer = document.createElement('div');
  layer.id = 'touchControls';
  layer.className = 'touch-controls';
  layer.setAttribute('role', 'group');
  layer.setAttribute('aria-label', 'P1 touch controls');
  layer.hidden = true;
  const rotate = document.createElement('div');
  rotate.id = 'rotateHint';
  rotate.className = 'rotate-hint';
  rotate.setAttribute('role', 'note');
  const rotateText = document.createElement('span');
  rotateText.textContent = 'Best in landscape';
  const rotateDismiss = document.createElement('button');
  rotateDismiss.type = 'button';
  rotateDismiss.id = 'rotateDismiss';
  rotateDismiss.className = 'rotate-hint__dismiss';
  rotateDismiss.textContent = '×';
  rotateDismiss.setAttribute('aria-label', 'Dismiss landscape hint');
  rotate.append(rotateText, rotateDismiss);
  rotate.hidden = true;
  host.app.append(layer, rotate);

  let active = false;
  let fullscreenFailed = false;
  let immersive = false;
  let hintDismissed = touchSettings.hintDismissed;
  let playerChassis: ChassisId = 'striker';
  const surfaces: Surface[] = [];
  const altButton = document.createElement('button');
  altButton.type = 'button';
  altButton.id = 'altBtn';
  altButton.className = 'touch-alt';
  altButton.setAttribute('aria-label', 'Lay mine');
  altButton.textContent = 'Mine';
  let altPointer: number | null = null;

  retainBackgroundTouchFocus({
    app: host.app,
    stage: host.stage,
    isActive: () => active && toggle.checked,
    focusGame: () => {
      host.focusGame();
    },
  });

  rotateDismiss.addEventListener('click', () => {
    host.onUiClick();
    host.focusGame();
    hintDismissed = true;
    touchSettings.hintDismissed = true;
    writeTouchSettings(touchSettings);
    rotate.hidden = true;
  });

  function compact(): boolean {
    return compactLayout(capable, toggle.checked);
  }

  function fullscreenActive(): boolean {
    return document.fullscreenElement === host.app || immersive;
  }

  function supportsElementFullscreen(): boolean {
    return typeof host.app.requestFullscreen === 'function';
  }

  function resetVisual(surface: Surface): void {
    surface.element.classList.remove('engaged');
    surface.element.classList.remove('firing');
    surface.thumb.style.transform = 'translate(-50%, -50%)';
  }

  function syncHoldFireVisuals(): void {
    const ui = holdFireUiState(playerChassis, touchSettings.holdFire);
    host.app.style.setProperty('--hold-fire-start', String(touchSettings.holdFireStart));
    holdFireDistance.value = touchSettings.holdFireStart.toFixed(2);
    holdFireInput.checked = ui.checked;
    holdFireInput.disabled = ui.toggleDisabled;
    holdFireDistanceRow.hidden = ui.distanceHidden;
    holdFireDistance.disabled = ui.distanceDisabled;
    for (const surface of surfaces) {
      if (surface.control === 'aim') {
        surface.element.classList.toggle('hold-fire-off', !ui.checked);
        surface.element.classList.toggle('firing', adapter.isHoldFiring());
      }
    }
  }

  function applyTouchSettings(next: Partial<TouchSettings>): void {
    touchSettings.holdFire =
      typeof next.holdFire === 'boolean' ? next.holdFire : touchSettings.holdFire;
    touchSettings.holdFireStart =
      typeof next.holdFireStart === 'number' && Number.isFinite(next.holdFireStart)
        ? Math.min(
            TOUCH_HOLD_FIRE_START_MAX,
            Math.max(TOUCH_HOLD_FIRE_START_MIN, next.holdFireStart),
          )
        : touchSettings.holdFireStart;
    adapter.setHoldFireConfig(touchSettings);
    writeTouchSettings(touchSettings);
    syncHoldFireVisuals();
  }

  function syncHoldFireMode(): void {
    // Mortar uses hold as a fire gesture (charge), so force hold-fire on.
    // Releasing the aim stick below threshold emits fire=false, which the sim
    // interprets as a Mortar release (tap/lob by held duration) — intentional.
    // The distance setting is irrelevant for Mortar, so its row is hidden.
    const forced = playerChassis === 'mortar';
    holdFireInput.title = forced
      ? 'Hold to fire is required for Mortar (hold to charge, release to lob).'
      : 'Keep firing while the aim stick is held past the hold-fire distance.';
    adapter.setHoldFireConfig({
      holdFire: forced ? true : touchSettings.holdFire,
      holdFireStart: touchSettings.holdFireStart,
    });
    syncHoldFireVisuals();
  }

  function syncAltMode(): void {
    const show = playerChassis === 'striker';
    altButton.hidden = !show;
    altButton.disabled = !show;
    altButton.setAttribute('aria-label', 'Lay mine');
  }

  function updateTouchLayout(): void {
    const styles = getComputedStyle(host.app);
    const insetLeft = safeAreaInset(Number.parseFloat(styles.paddingLeft) || 0);
    const insetRight = safeAreaInset(Number.parseFloat(styles.paddingRight) || 0);
    const gutter = toggle.checked
      ? computeTouchGutter(window.innerWidth, window.innerHeight, insetLeft, insetRight)
      : 0;
    const value = `${String(gutter)}px`;
    if (host.app.style.getPropertyValue('--gut') !== value) {
      host.app.style.setProperty('--gut', value);
    }
    layer.classList.toggle('gutter', gutter > 0);
  }

  function releaseCapture(surface: Surface, id: number): void {
    if (surface.element.hasPointerCapture(id)) {
      surface.element.releasePointerCapture(id);
    }
  }

  function finishAlt(event: PointerEvent): void {
    if (altPointer !== event.pointerId) {
      return;
    }
    altPointer = null;
    adapter.releaseAlt();
    altButton.classList.remove('engaged');
    if (altButton.hasPointerCapture(event.pointerId)) {
      altButton.releasePointerCapture(event.pointerId);
    }
  }

  function clear(): void {
    const held = surfaces.map((surface) => ({ surface, id: surface.pointer }));
    const heldAlt = altPointer;
    adapter.clear();
    for (const surface of surfaces) {
      surface.pointer = null;
      resetVisual(surface);
    }
    for (const { surface, id } of held) {
      if (id !== null) {
        releaseCapture(surface, id);
      }
    }
    altPointer = null;
    altButton.classList.remove('engaged');
    if (heldAlt !== null && altButton.hasPointerCapture(heldAlt)) {
      altButton.releasePointerCapture(heldAlt);
    }
    syncHoldFireVisuals();
  }

  function showThumb(surface: Surface, event: PointerEvent): void {
    surface.thumb.style.transform = thumbTransform(
      event.clientX - surface.cx,
      event.clientY - surface.cy,
      surface.radius,
    );
  }

  function finish(surface: Surface, event: PointerEvent, cancelled: boolean): void {
    if (surface.pointer !== event.pointerId) {
      return;
    }
    surface.pointer = null;
    if (cancelled) {
      adapter.cancel(event.pointerId);
    } else {
      adapter.end(
        event.pointerId,
        event.clientX - surface.cx,
        event.clientY - surface.cy,
        event.timeStamp,
      );
    }
    resetVisual(surface);
    releaseCapture(surface, event.pointerId);
  }

  function addSurface(control: TouchControl, text: string): void {
    const element = document.createElement('div');
    element.id = control === 'move' ? 'driveZone' : 'aimZone';
    element.className = `touch-zone touch-${control}`;
    element.setAttribute('role', 'group');
    element.setAttribute('aria-label', text);
    const activeVisual = document.createElement('span');
    activeVisual.className = 'touch-active';
    const base = document.createElement('span');
    base.className = 'touch-stick-base';
    if (control === 'aim') {
      const holdRing = document.createElement('span');
      holdRing.className = 'touch-hold-ring';
      holdRing.setAttribute('aria-hidden', 'true');
      base.append(holdRing);
    }
    const thumb = document.createElement('span');
    thumb.className = 'touch-thumb';
    activeVisual.append(base, thumb);
    element.append(activeVisual);
    layer.append(element);
    const surface: Surface = {
      element,
      active: activeVisual,
      thumb,
      control,
      pointer: null,
      cx: 0,
      cy: 0,
      radius: 0,
    };
    surfaces.push(surface);

    element.addEventListener('pointerdown', (event) => {
      if (!active || !toggle.checked || event.button !== 0) {
        return;
      }
      const rect = element.getBoundingClientRect();
      const cx = event.clientX;
      const cy = event.clientY;
      const radius = TOUCH_STICK_RADIUS;
      if (!adapter.begin(control, event.pointerId, 0, 0, radius, event.timeStamp)) {
        return;
      }
      surface.pointer = event.pointerId;
      surface.cx = cx;
      surface.cy = cy;
      surface.radius = radius;
      surface.active.style.left = `${String(cx - rect.left)}px`;
      surface.active.style.top = `${String(cy - rect.top)}px`;
      try {
        element.setPointerCapture(event.pointerId);
      } catch {
        adapter.cancel(event.pointerId);
        surface.pointer = null;
        resetVisual(surface);
        return;
      }
      event.preventDefault();
      host.focusGame();
      element.classList.add('engaged');
      showThumb(surface, event);
    });
    element.addEventListener('pointermove', (event) => {
      if (surface.pointer === event.pointerId) {
        adapter.move(event.pointerId, event.clientX - surface.cx, event.clientY - surface.cy);
        showThumb(surface, event);
        if (surface.control === 'aim') {
          surface.element.classList.toggle('firing', adapter.isHoldFiring());
        }
      }
    });
    element.addEventListener('pointerup', (event) => {
      finish(surface, event, false);
    });
    element.addEventListener('pointercancel', (event) => {
      finish(surface, event, true);
    });
    element.addEventListener('lostpointercapture', (event) => {
      finish(surface, event, true);
    });
    element.addEventListener('contextmenu', (event) => {
      event.preventDefault();
    });
  }

  function addRest(control: TouchControl, text: string): void {
    const rest = document.createElement('div');
    rest.id = control === 'move' ? 'driveRest' : 'aimRest';
    rest.className = `touch-rest touch-rest-${control}`;
    rest.setAttribute('aria-hidden', 'true');
    const label = document.createElement('span');
    label.className = 'touch-rest-label';
    label.textContent = text;
    rest.append(label);
    layer.append(rest);
  }

  addSurface('move', 'Drive zone');
  addSurface('aim', 'Aim and fire zone');
  addRest('move', 'DRIVE');
  addRest('aim', 'AIM + FIRE');
  layer.append(altButton);
  syncHoldFireVisuals();

  altButton.addEventListener('pointerdown', (event) => {
    if (!active || !toggle.checked || event.button !== 0 || altPointer !== null) {
      return;
    }
    altPointer = event.pointerId;
    adapter.pressAlt();
    try {
      altButton.setPointerCapture(event.pointerId);
    } catch {
      adapter.releaseAlt();
      altPointer = null;
      return;
    }
    event.preventDefault();
    host.focusGame();
    altButton.classList.add('engaged');
  });
  altButton.addEventListener('pointerup', finishAlt);
  altButton.addEventListener('pointercancel', finishAlt);
  altButton.addEventListener('lostpointercapture', finishAlt);
  altButton.addEventListener('contextmenu', (event) => {
    event.preventDefault();
  });

  toggle.addEventListener('change', () => {
    clear();
    updateTouchLayout();
    host.onSettingsChange();
  });

  holdFireInput.addEventListener('change', () => {
    applyTouchSettings({ holdFire: holdFireInput.checked });
  });

  holdFireDistance.addEventListener('input', () => {
    applyTouchSettings({ holdFireStart: holdFireDistance.valueAsNumber });
  });

  async function lockEscapeForFullscreen(): Promise<void> {
    const keyboard = (
      navigator as Navigator & { keyboard?: { lock?: (keys?: string[]) => Promise<void> } }
    ).keyboard;
    if (typeof keyboard?.lock !== 'function') {
      return;
    }
    try {
      await keyboard.lock(['Escape']);
    } catch {
      // Best-effort: without keyboard lock some browsers exit fullscreen on Esc.
    }
  }

  function unlockEscapeForFullscreen(): void {
    const keyboard = (navigator as Navigator & { keyboard?: { unlock?: () => void } }).keyboard;
    if (typeof keyboard?.unlock === 'function') {
      keyboard.unlock();
    }
  }

  async function toggleFullscreen(): Promise<void> {
    fullscreenFailed = false;

    if (supportsElementFullscreen()) {
      try {
        if (document.fullscreenElement === host.app) {
          unlockEscapeForFullscreen();
          await document.exitFullscreen();
        } else if (document.fullscreenEnabled) {
          await host.app.requestFullscreen();
          await lockEscapeForFullscreen();
        } else {
          immersive = !immersive;
        }
      } catch {
        if (document.fullscreenElement !== host.app) {
          // Decouple from browser-chrome fullscreen (F11): when the real Fullscreen
          // API exists/enabled but the request is denied, don't enter the CSS
          // immersive fallback (that would create a conflicting pseudo-fullscreen).
          if (!document.fullscreenEnabled) {
            immersive = !immersive;
          } else {
            fullscreenFailed = true;
          }
        } else {
          fullscreenFailed = true;
        }
      }
    } else {
      immersive = !immersive;
    }

    updateTouchLayout();
    host.onGeometryChange();
  }

  function geometryChanged(): void {
    clear();
    updateTouchLayout();
    host.onGeometryChange();
  }

  window.addEventListener('resize', geometryChanged);
  landscape.addEventListener('change', geometryChanged);
  document.addEventListener('fullscreenchange', () => {
    if (document.fullscreenElement !== host.app) {
      immersive = false;
      unlockEscapeForFullscreen();
    } else {
      void lockEscapeForFullscreen();
    }
    geometryChanged();
  });
  window.addEventListener('pagehide', () => {
    immersive = false;
  });

  return {
    get enabled() {
      return toggle.checked;
    },
    get compact() {
      return compact();
    },
    get touchCapable() {
      return capable;
    },
    get fullscreenActive() {
      return fullscreenActive();
    },
    get fullscreenUnavailable() {
      return fullscreenFailed;
    },
    get touchInput() {
      return toggle;
    },
    get altButton() {
      return altButton;
    },
    activeStickCount() {
      return active ? adapter.activeStickCount() : 0;
    },
    clear,
    setPlayerChassis(chassis) {
      playerChassis = chassis;
      syncHoldFireMode();
      syncAltMode();
    },
    toggleFullscreen,
    get holdFireInput() {
      return holdFireInput;
    },
    get holdFireDistanceRow() {
      return holdFireDistanceRow;
    },
    sync(mode, state) {
      const nextActive = toggle.checked && state === 'playing';
      if (active && !nextActive) {
        clear();
      }
      active = nextActive;
      layer.hidden = !active;
      host.app.classList.toggle('compact', compact());
      host.app.classList.toggle('immersive', immersive);
      host.app.classList.toggle('mobile-solo', mode === 'solo');
      host.app.classList.toggle('touch-enabled', toggle.checked);
      syncHoldFireMode();
      syncAltMode();
      updateTouchLayout();
      // Show the hint during play only; on portrait pre-launch menus the fixed
      // hint overlaps the launch controls.
      rotate.hidden = !(
        state === 'playing' && portraitHintVisible(landscape.matches, toggle.checked, hintDismissed)
      );
    },
    readCommand(fallback) {
      const command = active ? adapter.readCommand(fallback) : fallback;
      if (active) {
        for (const surface of surfaces) {
          if (surface.control === 'aim') {
            surface.element.classList.toggle('firing', adapter.isHoldFiring());
          }
        }
      }
      return command;
    },
  };
}
