import './styles.css';
import './mobile.css';
import { createBrowserPlayback } from './audio/browser';
import { createAudioControls } from './audio/controls';
import { createAudioSession } from './audio/session';
import { createSoundToggle, type AudioSettings } from './audio/sound-toggle';
import { CONFIG } from './config';
import {
  cycleDevice,
  cycleMovementScheme,
  isActionName,
  keyboardHint,
  loadControlProfiles,
  profileFor,
  removeActionBinding,
  resetAllControls,
  resetPlayerControls,
  saveControlProfiles,
  setActionBinding,
  setProfileDeadzone,
  setProfileTriggerThreshold,
  withProfileField,
  type ControlProfiles,
  type InputBinding,
  type PlayerIndex,
} from './input/bindings';
import { GamepadAdapter, type GamepadSource, type MenuDirection } from './input/gamepad';
import { KeyboardAdapter } from './input/keyboard';
import { createMobileControls, gamepadMode, gamepadSlot, touchHelperText } from './input/mobile';
import { applyMovementScheme } from './input/routing';
import { SLIDER_KEYS } from './input/slider-keys';
import { controlsPanelMarkup, type CaptureState } from './presentation/controls-panel';
import { advanceWorld } from './presentation/body-heading';
import {
  fallbackMapName,
  levelPreviewMarkup,
  levelSelectMarkup,
  validRoomOrFirst,
  type MenuScreen,
} from './presentation/level-select';
import { tanksLabel, tanksSelectMarkup } from './presentation/tanks-select';
import { defeatReviewMarkup } from './presentation/defeat-review';
import { formatHudStatus, hudAimText, hudDisabledStatus } from './presentation/hud-model';
import { hordeHudModel, hordeSummaryMarkup, sessionBestTransition } from './presentation/horde-hud';
import { stepRoomSelection, visibleRowCount } from './presentation/level-list';
import { createRenderer } from './render/renderer';
import { DEFAULT_VISUAL_OPTIONS, type VisualOptions } from './render/visual-options';
import {
  getActiveThemeId,
  getTheme,
  getThemes,
  setActiveThemeId,
  startingTheme,
  themeConfigErrors,
} from './render/themes';
import { prepareThemeArtwork, ThemeLoadError, type PreparedTheme } from './render/theme-runtime';
import {
  enemyCounts,
  gateCountForMap,
  HORDES,
  MAPS,
  validateCampaign,
  validateHordes,
  type MapData,
  type MapValidation,
} from './sim/maps';
import {
  CHASSIS_ORDER,
  isChassisId,
  parseLoadout,
  type ChassisId,
  type PlayerLoadout,
} from './sim/chassis';
import {
  DEFAULT_RULES,
  applyRulesToWorld,
  cloneRules,
  nextEasyModeSetting,
  nextFriendlyFireMode,
} from './sim/rules';
import type {
  Command,
  EasyModeSetting,
  FriendlyFireMode,
  GameState,
  Mode,
  RuleSettings,
  RunKind,
  Tank,
  World,
} from './sim/types';
import {
  canTriggerSharedRetry,
  createEmptyWorld,
  createWorld,
  createWorldForRun,
  discardGestures,
} from './sim/world';
import { installTestBridge } from './test-bridge';

// Cheap, DOM-free boot check: every authored room is validated once so level
// select can disable broken cards instead of failing only after selection.
const mapChecks = validateCampaign(MAPS);
const hordeChecks = validateHordes(HORDES);

function mapsForKind(runKind: RunKind): readonly MapData[] {
  return runKind === 'horde' ? HORDES : MAPS;
}

function checksForKind(runKind: RunKind): readonly MapValidation[] {
  return runKind === 'horde' ? hordeChecks : mapChecks;
}

function requireElement(id: string): HTMLElement {
  const element = document.getElementById(id);
  if (element === null) {
    throw new Error(`Missing required element #${id}`);
  }
  return element;
}

function requireCanvas(id: string): HTMLCanvasElement {
  const element = requireElement(id);
  if (!(element instanceof HTMLCanvasElement)) {
    throw new Error(`Required element #${id} is not a canvas`);
  }
  return element;
}

const app = requireElement('app');
const stage = requireElement('stage');
const canvas = requireCanvas('game');
const overlay = requireElement('overlay');
const dialog = requireElement('dialog');
const defeatReview = requireElement('defeatReview');
const pauseButton = requireElement('pauseBtn');
const debugOutput = requireElement('debug');
const toastElement = requireElement('toast');

const hud = requireElement('hud');
const hudPlayers = [requireElement('hudP1'), requireElement('hudP2')];
const roomName = requireElement('roomName');
const roomInfo = requireElement('roomInfo');
const roomEnemies = requireElement('roomEnemies');
const statusElements = [requireElement('status1'), requireElement('status2')];
const chassisElements = [requireElement('chassis1'), requireElement('chassis2')];
const pipElements = [requireElement('pips1'), requireElement('pips2')];
const minePipElements = [requireElement('minePips1'), requireElement('minePips2')];
const cooldownElements = [requireElement('cooldown1'), requireElement('cooldown2')];
const cooldownFillElements = [requireElement('cooldownFill1'), requireElement('cooldownFill2')];
const waveIcons = requireElement('waveIcons');
const hordeBanner = requireElement('hordeBanner');
const hordeBannerTitle = requireElement('hordeBannerTitle');
const hordeBannerNote = requireElement('hordeBannerNote');
const hordeBannerIcons = requireElement('hordeBannerIcons');
const hordeProgressFill = requireElement('hordeProgressFill');

const audio = createAudioSession(createBrowserPlayback());
const settings: AudioSettings = { muted: false, music: 0.2, effects: 0.7 };
const sound = createSoundToggle(audio, settings, dialog);
const renderer = createRenderer(canvas);
const keyboard = new KeyboardAdapter();
const gamepads = new GamepadAdapter();
let controlProfiles: ControlProfiles = loadControlProfiles();
keyboard.setProfiles(controlProfiles);
gamepads.setProfiles(controlProfiles);
let controlsPlayer: PlayerIndex = 0;
let pendingCapture: CaptureState | null = null;
let returnFocusTestId: string | null = null;
const gamepadSource: GamepadSource = {
  getGamepads: () => (typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : []),
};

let pauseReason = '';
let lastShownState = '';
let accumulator = 0;
let debugEnabled = false;
let manualClock = false;
let menuScreen: MenuScreen = 'modes';
let selectedMode: Mode = 'coop';
let selectedRunKind: RunKind = 'campaign';
let selectedRoom = 0;
let hordeSessionBest: number | null = null;
let hordeDefeatNewBest = false;
let hordeDefeatWorld: World | null = null;
let defeatReviewWorld: World | null = null;
let defeatReviewActive = false;
let levelTriggerAction: string | null = null;
let levelWindowRows = 1;
let levelPreviewKey = '';
let selectedThemeId = getActiveThemeId();
let visualOptions: VisualOptions = DEFAULT_VISUAL_OPTIONS;
let ruleSettings: RuleSettings = cloneRules(DEFAULT_RULES);
renderer.setVisualOptions(visualOptions);
let bootFailed = false;
let errorTitle = 'This map needs a fix';
let returnFocusAction: string | null = null;
let confirmationReturnScreen: 'levels' | 'modes' | 'tanks' = 'modes';
let confirmationFocusAction: string | null = null;
let tanksReturnScreen: 'levels' | 'modes' = 'levels';
type Confirmation =
  | {
      readonly kind: 'launch';
      readonly room: number;
      readonly mode: Mode;
      readonly runKind: RunKind;
    }
  | { readonly kind: 'menu' }
  | { readonly kind: 'tanks-restart' };
let confirmation: Confirmation | null = null;

const bootParams = new URLSearchParams(window.location.search);
const bootMode: Mode = bootParams.get('mode') === 'solo' ? 'solo' : 'coop';
let loadout: PlayerLoadout = parseLoadout(bootParams.get('tanks'));

let world: World;
try {
  world = createWorld(0, bootMode, loadout, ruleSettings);
  world.state = 'menu';
} catch (error) {
  world = createEmptyWorld('coop');
  world.state = 'error';
  pauseReason = error instanceof Error ? error.message : String(error);
}

let reviewPanel:
  | {
      recordFrame(frame: {
        timestamp: number;
        world: World;
        simulationSteps: number;
        simMs: number;
        renderMs: number;
        hudMs: number;
        clamped: boolean;
      }): void;
      refreshLayout(): void;
      recordEvent(kind: string, detail: string): void;
      setPauseReason(reason: string): void;
    }
  | undefined;
if (__REVIEW_BUILD__) {
  const { installReviewPanel } = await import('./review/review-panel');
  reviewPanel = installReviewPanel({
    canvas,
    buildInfo: {
      commit: __BUILD_COMMIT__,
      builtAt: __BUILD_TIME__,
      mode: __BUILD_MODE__,
    },
    getGamepads: () => (typeof navigator.getGamepads === 'function' ? navigator.getGamepads() : []),
    getTouchSticksActive: () => mobile.activeStickCount(),
    getHeldKeyCount: () => keyboard.heldCount(),
  });
  const invalidRooms = mapChecks.filter((check) => !check.ok);
  reviewPanel.recordEvent(
    'map-validation',
    invalidRooms.length === 0
      ? `Boot validation: all ${String(MAPS.length)} rooms valid`
      : `Boot validation: ${String(invalidRooms.length)} invalid · ${invalidRooms
          .map((check) => `${check.map.name}: ${check.errors[0] ?? 'unknown error'}`)
          .join(' · ')}`,
  );
}

const mobile = createMobileControls({
  app,
  stage,
  focusGame,
  onUiClick: () => {
    audio.play('uiClick');
  },
  onSettingsChange: () => {
    clearInputs();
    pauseGame('Controls changed — resume when ready.');
    lastShownState = '';
    setOverlay();
    updateHUD();
  },
  onGeometryChange: () => {
    clearInputs();
    renderer.resize();
    reviewPanel?.refreshLayout();
    setOverlay();
  },
});
mobile.setPlayerChassis(loadout[0]);

let toastTimer: number | undefined;

function toast(message: string): void {
  toastElement.textContent = message;
  toastElement.hidden = false;
  if (toastTimer !== undefined) {
    window.clearTimeout(toastTimer);
  }
  toastTimer = window.setTimeout(() => {
    toastElement.hidden = true;
    toastTimer = undefined;
  }, 4000);
}

function setText(element: HTMLElement, value: string): void {
  if (element.textContent !== value) {
    element.textContent = value;
  }
}

function setAttr(element: HTMLElement, name: string, value: string): void {
  if (element.getAttribute(name) !== value) {
    element.setAttribute(name, value);
  }
}

function ensurePips(container: HTMLElement, count: number, cls: string): void {
  while (container.children.length < count) {
    const el = document.createElement('s');
    if (cls) el.className = cls;
    container.append(el);
  }
  while (container.children.length > count) {
    container.lastElementChild?.remove();
  }
}

function renderHudStatus(index: number, player: Tank | undefined, world: World): void {
  const statusEl = statusElements[index];
  const chassisEl = chassisElements[index];
  const pips = pipElements[index];
  const minePips = minePipElements[index];
  const cooldown = cooldownElements[index];
  const cooldownFill = cooldownFillElements[index];
  const pill = hudPlayers[index];
  if (!statusEl || !chassisEl || !pips || !minePips || !cooldown || !cooldownFill || !pill) return;

  if (player === undefined) {
    setText(chassisEl, '');
    setText(statusEl, '— Solo');
    pips.hidden = true;
    minePips.hidden = true;
    cooldown.hidden = true;
    setAttr(pill, 'data-aim', 'Solo team size: 1');
    return;
  }

  if (!player.alive) {
    const disabled = hudDisabledStatus(player, world);
    setText(chassisEl, formatHudStatus(player).chassisLabel);
    setText(statusEl, disabled.label);
    pips.hidden = true;
    minePips.hidden = true;
    cooldown.hidden = true;
    setAttr(pill, 'data-aim', disabled.hint);
    return;
  }

  const status = formatHudStatus(player);
  setText(chassisEl, status.chassisLabel);
  setText(statusEl, '');
  setAttr(pill, 'data-aim', hudAimText(player));

  if (status.shells) {
    pips.hidden = false;
    ensurePips(pips, status.shells.capacity, '');
    for (const [i, pip] of [...pips.children].entries()) {
      const ready = i < status.shells.ready;
      pip.classList.toggle('spent', !ready);
      pip.classList.toggle('recharging', i === status.shells.ready && status.shells.recharge > 0);
      (pip as HTMLElement).style.setProperty(
        '--fill',
        i === status.shells.ready ? String(status.shells.recharge) : ready ? '1' : '0',
      );
    }
  } else {
    pips.hidden = true;
  }

  if (status.minePips.length > 0) {
    minePips.hidden = false;
    ensurePips(minePips, status.minePips.length, 'mine-pip');
    for (const [i, pip] of [...minePips.children].entries()) {
      pip.classList.toggle('spent', !status.minePips[i]);
    }
  } else {
    minePips.hidden = true;
  }

  const meter = status.cooldown ?? status.bumper;
  if (meter) {
    cooldown.hidden = false;
    cooldown.classList.toggle('ready', meter.ready);
    cooldownFill.style.width = `${String(meter.ratio * 100)}%`;
  } else {
    cooldown.hidden = true;
  }
}

function focusGame(): void {
  stage.focus({ preventScroll: true });
}

function ownsFocus(): boolean {
  return app.contains(document.activeElement);
}

function clearInputs(): void {
  keyboard.clear();
  gamepads.clear();
  mobile.clear();
  discardGestures(world);
}

function applyControlProfiles(next: ControlProfiles): void {
  controlProfiles = next;
  saveControlProfiles(next);
  keyboard.setProfiles(next);
  gamepads.setProfiles(next);
}

function pollGamepads(): void {
  const previous = gamepads.assigned.map((pad) => `${String(pad.index)}:${pad.id}`);
  const startRequest = { pending: false };
  gamepads.poll(gamepadMode(world.mode, mobile.enabled), gamepadSource, {
    onPause: () => {
      startRequest.pending = true;
    },
    isMenuActive: () => world.state !== 'playing',
    onMenuDirection: (direction) => {
      menuDirection(direction);
    },
    onMenuConfirm: () => {
      confirmMenu();
    },
    onMenuBack: () => {
      menuBack();
    },
    isCapturing: () => pendingCapture !== null && pendingCapture.device === 'gamepad',
    onCapture: (binding) => {
      finishCapture(binding);
    },
  });
  const next = gamepads.assigned.map((pad) => `${String(pad.index)}:${pad.id}`);
  const changed =
    previous.length !== next.length || previous.some((id, index) => id !== next[index]);
  const lost = previous.some((id) => !next.includes(id));
  if (changed) {
    clearInputs();
  }
  if (lost && mobile.compact && world.mode === 'coop') {
    pauseGame('Controller disconnected — reconnect, release controls, then resume.');
  } else if (startRequest.pending && !(changed && mobile.compact && world.mode === 'coop')) {
    togglePause();
  }
}

function readCommand(index: number): Command {
  const player: PlayerIndex = index === 0 ? 0 : 1;
  const profile = profileFor(controlProfiles, player);
  const fallback = keyboard.readCommand(index);
  const slot = gamepadSlot(index, world.mode, mobile.enabled, controlProfiles.swapPads);
  const command = slot === null ? fallback : gamepads.readCommand(slot, fallback, profile);
  const withTouch = index === 0 && mobile.enabled ? mobile.readCommand(command) : command;
  return applyMovementScheme(withTouch, profile.movementScheme);
}

const LOGO_COLORS = ['#ef4444', '#f59e0b', '#22c55e', '#3b82f6', '#a855f7'] as const;

function logoRow(word: string, offset: number, tilt: number): string {
  return Array.from(word)
    .map((char, index) => {
      const color = LOGO_COLORS[(index + offset) % LOGO_COLORS.length] ?? '#ef4444';
      const angle = index % 2 === 1 ? tilt : -tilt;
      return `<b style="background:${color};transform:rotate(${String(angle)}deg)">${char}</b>`;
    })
    .join('');
}

function toyboxLogoHTML(): string {
  return `<h1 id="dialogTitle" class="logo" aria-label="Toybox Tanks">${logoRow('TOYBOX', 0, 3)}<br>${logoRow('TANKS', 2, -3)}</h1>`;
}

function tipSignHTML(): string {
  const p1 = keyboardHint(profileFor(controlProfiles, 0)).replaceAll(' · ', ' + ');
  const p2 = keyboardHint(profileFor(controlProfiles, 1)).replaceAll(' · ', ' + ');
  const text = mobile.enabled
    ? 'Left thumb drive · Right thumb aim + fire'
    : `Gamepad or keyboard: P1 ${p1} · P2 ${p2}`;
  return `<div class="sign">${text}</div>`;
}

function button(label: string, action: string, primary = false): string {
  const classes = primary ? 'wood-btn wood-btn-green' : 'wood-btn';
  return `<button type="button" data-action="${action}" class="${classes}">${label}</button>`;
}

interface FullscreenButtonState {
  readonly label: string;
  readonly disabled: boolean;
}

function fullscreenButtonState(): FullscreenButtonState {
  const active = mobile.fullscreenActive;
  const unavailable = mobile.fullscreenUnavailable;
  return {
    label: active ? 'Exit Fullscreen' : unavailable ? 'Fullscreen unavailable' : 'Fullscreen',
    disabled: !active && unavailable,
  };
}

function fullscreenActionButton(): string {
  const state = fullscreenButtonState();
  return `<button type="button" id="fullscreenBtn" data-action="fullscreen" class="wood-btn"${state.disabled ? ' disabled' : ''}>${state.label}</button>`;
}

function syncFullscreenButtons(): void {
  const state = fullscreenButtonState();
  for (const control of dialog.querySelectorAll<HTMLButtonElement>('[data-action="fullscreen"]')) {
    if (control.textContent !== state.label) control.textContent = state.label;
    if (control.disabled !== state.disabled) control.disabled = state.disabled;
  }
}

interface OverlayContent {
  readonly head: string;
  readonly text?: string;
  readonly actions: string;
  readonly className?: string;
  readonly body?: string;
}

const FRIENDLY_FIRE_LABELS: Record<FriendlyFireMode, string> = {
  on: 'On',
  off: 'Off',
  self: 'Self-hit',
  freeze: 'Freeze',
};

const EASY_MODE_LABELS: Record<EasyModeSetting, string> = {
  off: 'Off',
  '2': '2 hits',
  '3': '3 hits',
  invulnerable: 'Invulnerable',
};

function optionsContent(): OverlayContent {
  return {
    head: '<h1 id="dialogTitle">Options</h1>',
    actions: button('Back', 'back', true),
    className: 'options-screen',
    body: `<div class="options-panel"><div class="option-rows" data-options-rows><div class="option-row"><span>Sound</span><button type="button" data-action="sound" class="wood-btn wood-btn-small">Sound on</button></div><div class="option-row"><span>Style</span><button type="button" data-action="style" data-testid="style-toggle" class="wood-btn wood-btn-small">Default</button></div><div class="option-row"><span>Trails</span><button type="button" data-action="trails" data-testid="trail-toggle" class="wood-btn wood-btn-small" aria-pressed="true">Trails on</button></div><div class="option-row"><span>Guide halos</span><button type="button" data-action="halo-guides" data-testid="halo-toggle" class="wood-btn wood-btn-small" aria-pressed="true">Halo guides on</button></div></div></div>`,
  };
}

function controlsContent(): OverlayContent {
  return {
    head: '<h1 id="dialogTitle">Controls</h1>',
    actions: button('Back', 'controls-back', true),
    className: 'controls-screen',
    body: controlsPanelMarkup({
      profiles: controlProfiles,
      player: controlsPlayer,
      capture: pendingCapture,
    }),
  };
}

function loadoutChangedFromWorld(): boolean {
  const first = world.players[0]?.chassis;
  if (first !== undefined && loadout[0] !== first) return true;
  const second = world.players[1]?.chassis;
  return second !== undefined && loadout[1] !== second;
}

function pausedSameRoom(): boolean {
  return (
    world.state === 'paused' &&
    selectedMode === world.mode &&
    selectedRunKind === world.runKind &&
    selectedRoom === world.room
  );
}

function recordHordeRunEnd(): void {
  if (world.runKind === 'horde' && world.horde !== null) {
    hordeSessionBest = sessionBestTransition(
      hordeSessionBest,
      world.horde.stats.wavesReached,
    ).bestWave;
  }
}

function recordHordeDefeat(): void {
  if (world.runKind !== 'horde' || world.horde === null || hordeDefeatWorld === world) {
    return;
  }
  hordeDefeatWorld = world;
  const transition = sessionBestTransition(hordeSessionBest, world.horde.stats.wavesReached);
  hordeDefeatNewBest = transition.newBest;
  hordeSessionBest = transition.bestWave;
}

function inDefeatReview(): boolean {
  return defeatReviewActive && world.state === 'defeat' && menuScreen === 'modes';
}

function openDefeatDetails(): void {
  if (world.state !== 'defeat' || !defeatReviewActive) {
    return;
  }
  defeatReviewActive = false;
  lastShownState = '';
  clearInputs();
  accumulator = 0;
  setOverlay();
  updateHUD();
}

function launchLabelForSelection(): string {
  return pausedSameRoom() && loadoutChangedFromWorld() ? 'Restart with new tanks' : 'Roll out!';
}

function midRoomLoadoutChanged(): boolean {
  return pausedSameRoom() && loadoutChangedFromWorld();
}

function levelSelectContent(): OverlayContent {
  return {
    head: '',
    actions: '',
    className: 'level-select',
    body: levelSelectMarkup({
      maps: mapsForKind(selectedRunKind),
      mode: selectedMode,
      selectedRoom,
      checks: checksForKind(selectedRunKind),
      tanksLabel: tanksLabel(loadout, selectedMode),
      loadout,
      launchLabel: launchLabelForSelection(),
      runKind: selectedRunKind,
      helperText: preLaunchHelperText(),
    }),
  };
}

function preLaunchHelperText(): string {
  return mobile.touchCapable ? touchHelperText(selectedMode, mobile.enabled) : '';
}

function tanksContent(): OverlayContent {
  return {
    head: '',
    actions: '',
    className: 'tanks-select-screen',
    body: tanksSelectMarkup({
      mode: selectedMode,
      loadout,
      midRoomChanged: midRoomLoadoutChanged(),
      helperText: preLaunchHelperText(),
    }),
  };
}

function confirmationContent(): OverlayContent {
  const pending = confirmation;
  if (pending === null) {
    return { head: '', actions: '' };
  }
  if (pending.kind === 'menu') {
    return {
      head: '<h1 id="dialogTitle">Leave the table?</h1>',
      text: 'The paused match will be lost.',
      actions: button('Cancel', 'confirm-cancel') + button('Main menu', 'confirm-accept'),
    };
  }
  if (pending.kind === 'tanks-restart') {
    const mapName =
      mapsForKind(world.runKind)[world.room]?.name ?? fallbackMapName(world.runKind, world.room);
    return {
      head: '<h1 id="dialogTitle">Restart with new tanks?</h1>',
      text: `The paused match in ${mapName} will be lost.`,
      actions: button('Cancel', 'confirm-cancel') + button('Restart room', 'confirm-accept'),
    };
  }
  const sameRoom =
    pending.room === world.room && pending.mode === world.mode && pending.runKind === world.runKind;
  const horde = pending.runKind === 'horde';
  const mapName =
    mapsForKind(pending.runKind)[pending.room]?.name ??
    fallbackMapName(pending.runKind, pending.room);
  return {
    head: `<h1 id="dialogTitle">${sameRoom ? (horde ? 'Restart run?' : 'Restart room?') : horde ? 'Switch arenas?' : 'Switch rooms?'}</h1>`,
    text: sameRoom
      ? `The paused match in ${mapName} will be lost.`
      : `The paused match will be lost. Start ${mapName}?`,
    actions:
      button('Cancel', 'confirm-cancel') +
      button(
        sameRoom
          ? horde
            ? 'Restart run'
            : 'Restart room'
          : horde
            ? 'Switch arena'
            : 'Switch room',
        'confirm-accept',
      ),
  };
}

// playtest speed label removed

function overlayContent(state: GameState): OverlayContent {
  if (menuScreen === 'confirm') {
    return confirmationContent();
  }
  if (menuScreen === 'levels') {
    return levelSelectContent();
  }
  if (menuScreen === 'tanks') {
    return tanksContent();
  }
  if (menuScreen === 'options') {
    return optionsContent();
  }
  if (menuScreen === 'controls') {
    return controlsContent();
  }
  switch (state) {
    case 'menu':
      return {
        head: toyboxLogoHTML() + tipSignHTML(),
        actions:
          button('Solo', 'solo', true) +
          button('Co-op 2 players', 'coop', true) +
          button('Horde Solo', 'horde-solo') +
          button('Horde Co-op', 'horde-coop') +
          button('Options', 'options') +
          button('Sound', 'sound') +
          fullscreenActionButton(),
        className: 'title-screen',
      };
    case 'paused':
      return {
        className: 'pause-screen',
        head: '<h1 id="dialogTitle">Pause</h1>',
        text: pauseReason || 'No shells move while paused. Press R for a shared retry.',
        actions:
          button('Resume', 'resume', true) +
          button(world.runKind === 'horde' ? 'Restart run' : 'Restart room', 'retry') +
          button(world.runKind === 'horde' ? 'Choose arena' : 'Choose room', 'levels') +
          button('Sound', 'sound') +
          button('Options', 'options') +
          fullscreenActionButton() +
          button('Main menu', 'menu'),
      };
    case 'cleared': {
      const nextMap = MAPS[world.room + 1];
      return {
        head: '<h1 id="dialogTitle">Room cleared!</h1>',
        text: `${
          world.mode === 'solo' ? 'Your tank is ready.' : 'Both tanks are ready.'
        } Next up: ${nextMap?.name ?? 'the next room'}`,
        actions:
          button('Next room', 'next', true) +
          button('Replay', 'retry') +
          button('Tanks', 'tanks') +
          button('Choose room', 'levels'),
      };
    }
    case 'defeat':
      if (world.runKind === 'horde' && world.horde !== null) {
        return {
          className: 'horde-summary-screen',
          head: '<h1 id="dialogTitle">Horde run over</h1>',
          body: `<div id="dialogText" class="sign horde-summary">${hordeSummaryMarkup(world.horde.stats, { bestWave: hordeSessionBest ?? world.horde.stats.wavesReached, newBest: hordeDefeatNewBest, mode: world.mode, loadout })}</div>`,
          actions:
            button('Retry (R)', 'retry', true) +
            button('Tanks', 'tanks') +
            button('Choose arena', 'levels') +
            button('Menu', 'menu'),
        };
      }
      return {
        head: '<h1 id="dialogTitle">A tiny setback</h1>',
        text: 'One hit and the whole team resets. Press R or Retry.',
        actions:
          button('Retry (R)', 'retry', true) +
          button('Tanks', 'tanks') +
          button('Choose room', 'levels') +
          button('Menu', 'menu'),
      };
    case 'completed':
      return {
        head: '<h1 id="dialogTitle">A clean toybox sweep!</h1>',
        text: `All ${String(MAPS.length)} rooms cleared. The tabletop belongs to the team.`,
        actions:
          button('Replay all rooms', 'replay', true) +
          button('Tanks', 'tanks') +
          button('Choose room', 'levels'),
      };
    case 'error':
      return {
        head: `<h1 id="dialogTitle">${errorTitle}</h1>`,
        text: pauseReason,
        actions: bootFailed ? '' : button('Main menu', 'menu', true),
      };
    case 'playing':
      return { head: '', actions: '' };
  }
}

function setOverlay(): void {
  if (world.state === 'defeat') {
    recordHordeDefeat();
    if (defeatReviewWorld !== world) {
      defeatReviewWorld = world;
      defeatReviewActive = true;
    }
  } else {
    defeatReviewActive = false;
  }
  audio.setState(world.state);
  mobile.sync(world.mode, world.state);
  const reviewShown = inDefeatReview();
  const overlayKey =
    menuScreen === 'confirm'
      ? `confirm:${confirmation?.kind ?? 'none'}`
      : menuScreen === 'levels'
        ? `levels:${selectedRunKind}`
        : menuScreen === 'tanks'
          ? `tanks:${selectedMode}:${loadout.join(',')}`
          : menuScreen === 'options'
            ? 'options'
            : menuScreen === 'controls'
              ? 'controls'
              : reviewShown
                ? `defeat-review:${world.runKind}`
                : world.state === 'menu'
                  ? `menu:${menuScreen}`
                  : world.state === 'paused'
                    ? 'paused'
                    : world.state;
  if (lastShownState === overlayKey) {
    syncFullscreenButtons();
    return;
  }

  lastShownState = overlayKey;
  clearInputs();
  accumulator = 0;
  overlay.hidden = world.state === 'playing' || reviewShown;
  defeatReview.hidden = !reviewShown;
  if (__REVIEW_BUILD__) {
    reviewPanel?.recordEvent('state', `${overlayKey} room=${String(world.room + 1)}`);
    reviewPanel?.setPauseReason(pauseReason);
  }

  if (world.state === 'playing') {
    focusGame();
    return;
  }

  if (reviewShown) {
    defeatReview.innerHTML = defeatReviewMarkup({
      runKind: world.runKind,
      mode: world.mode,
      stats: world.runKind === 'horde' ? (world.horde?.stats ?? null) : null,
      newBest: world.runKind === 'horde' && hordeDefeatNewBest,
    });
    const first = defeatReview.querySelector<HTMLButtonElement>('.wood-btn-green, button');
    if (first !== null) {
      first.focus({ preventScroll: true });
      first.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    return;
  }

  const content = overlayContent(world.state);
  dialog.className = content.className === undefined ? 'dialog' : `dialog ${content.className}`;

  if (content.className === 'level-select') {
    dialog.innerHTML = content.body ?? '';
    levelPreviewKey = '';
    updateLevelWindow(false, true);
  } else if (content.className === 'tanks-select-screen') {
    dialog.innerHTML = content.body ?? '';
  } else {
    const actions = content.actions === '' ? '' : `<div class="buttons">${content.actions}</div>`;
    const textBlock = content.text === undefined ? '' : '<div id="dialogText" class="sign"></div>';
    const inner = `${textBlock}${content.body ?? ''}`;
    const scroll = inner === '' ? '' : `<div class="dialog__content">${inner}</div>`;
    dialog.innerHTML = `<div class="head">${content.head}</div>${scroll}${actions}`;
    if (content.text !== undefined) {
      const dialogText = requireElement('dialogText');
      dialogText.textContent = content.text;
      if (world.state === 'error') {
        dialogText.style.whiteSpace = 'pre-wrap';
        dialogText.style.textAlign = 'left';
      }
    }
  }
  if (menuScreen === 'options') {
    mountOptions();
  }
  if (menuScreen === 'controls') {
    mountControls();
  }
  sound.sync();
  syncFullscreenButtons();

  const requestedAction = returnFocusAction ?? (menuScreen === 'confirm' ? 'confirm-cancel' : null);
  const requestedTestId = returnFocusTestId;
  const requested =
    requestedAction !== null
      ? dialog.querySelector<HTMLButtonElement>(`[data-action="${requestedAction}"]`)
      : requestedTestId === null
        ? null
        : dialog.querySelector<HTMLButtonElement>(`[data-testid="${requestedTestId}"]`);
  returnFocusAction = null;
  returnFocusTestId = null;
  const first =
    requested ??
    (menuScreen === 'levels'
      ? (dialog.querySelector('.lrow--selected') ?? dialog.querySelector('button'))
      : menuScreen === 'tanks'
        ? (dialog.querySelector<HTMLButtonElement>('.tank-card--selected') ??
          dialog.querySelector<HTMLButtonElement>('button'))
        : menuScreen === 'controls'
          ? (dialog.querySelector<HTMLButtonElement>('.controls-tab--active') ??
            dialog.querySelector<HTMLButtonElement>('button'))
          : (dialog.querySelector('.wood-btn-green') ?? dialog.querySelector('button')));
  if (first instanceof HTMLButtonElement) {
    first.focus({ preventScroll: true });
    first.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function ruleOptionRow(
  labelText: string,
  buttonText: string,
  action: string,
  testId: string,
  ariaLabel: string,
): HTMLElement {
  const row = document.createElement('div');
  row.className = 'option-row';
  const label = document.createElement('span');
  label.textContent = labelText;
  const control = document.createElement('button');
  control.type = 'button';
  control.className = 'wood-btn wood-btn-small';
  control.dataset.action = action;
  control.dataset.testid = testId;
  control.textContent = buttonText;
  control.setAttribute('aria-label', ariaLabel);
  row.append(label, control);
  return row;
}

function updateRuleButtons(): void {
  const set = (testId: string, text: string, ariaLabel: string): void => {
    const control = dialog.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
    if (control === null) return;
    control.textContent = text;
    control.setAttribute('aria-label', ariaLabel);
  };
  set(
    'friendly-fire-toggle',
    FRIENDLY_FIRE_LABELS[ruleSettings.friendlyFire],
    `Friendly fire: ${FRIENDLY_FIRE_LABELS[ruleSettings.friendlyFire]}`,
  );
  set(
    'easy-p1-toggle',
    EASY_MODE_LABELS[ruleSettings.easyMode[0]],
    `P1 help: ${EASY_MODE_LABELS[ruleSettings.easyMode[0]]}`,
  );
  set(
    'easy-p2-toggle',
    EASY_MODE_LABELS[ruleSettings.easyMode[1]],
    `P2 help: ${EASY_MODE_LABELS[ruleSettings.easyMode[1]]}`,
  );
}

function setRuleSettings(next: RuleSettings): void {
  ruleSettings = cloneRules(next);
  applyRulesToWorld(world, ruleSettings);
  updateRuleButtons();
  updateHUD();
}

function mountOptions(): void {
  const rows = dialog.querySelector<HTMLElement>('[data-options-rows]');
  if (rows === null) {
    return;
  }
  // The static sound, style, and visual option rows live in the markup above;
  // append only the mounted control rows. setOverlay resets dialog HTML when
  // Options opens.
  updateStyleButton();
  updateVisualOptionButtons();
  rows.append(audioControls.musicRow, audioControls.effectsRow);
  rows.append(
    ruleOptionRow(
      'Friendly fire',
      FRIENDLY_FIRE_LABELS[ruleSettings.friendlyFire],
      'friendly-fire',
      'friendly-fire-toggle',
      `Friendly fire: ${FRIENDLY_FIRE_LABELS[ruleSettings.friendlyFire]}`,
    ),
    ruleOptionRow(
      'P1 help',
      EASY_MODE_LABELS[ruleSettings.easyMode[0]],
      'easy-p1',
      'easy-p1-toggle',
      `P1 help: ${EASY_MODE_LABELS[ruleSettings.easyMode[0]]}`,
    ),
    ruleOptionRow(
      'P2 help',
      EASY_MODE_LABELS[ruleSettings.easyMode[1]],
      'easy-p2',
      'easy-p2-toggle',
      `P2 help: ${EASY_MODE_LABELS[ruleSettings.easyMode[1]]}`,
    ),
  );
  if (mobile.touchCapable) {
    const row = document.createElement('label');
    row.className = 'option-row';
    const label = document.createElement('span');
    label.textContent = 'Touch P1';
    row.append(label, mobile.touchInput);
    rows.append(row);

    const helperText = touchHelperText(world.mode, mobile.enabled);
    if (helperText !== '') {
      const helper = document.createElement('p');
      helper.className = 'option-note touch-helper';
      helper.id = 'touchHelper';
      helper.textContent = helperText;
      rows.append(helper);
    }

    const holdFireRow = document.createElement('label');
    holdFireRow.className = 'option-row';
    const holdFireLabel = document.createElement('span');
    holdFireLabel.textContent = 'Hold to fire';
    holdFireRow.append(holdFireLabel, mobile.holdFireInput);
    rows.append(holdFireRow, mobile.holdFireDistanceRow);
    if (loadout[0] === 'mortar') {
      const note = document.createElement('p');
      note.className = 'option-note';
      note.textContent = 'Hold to fire is forced for Mortar (hold to charge, release to lob).';
      rows.append(note);
    }
  }
  const controlsRow = document.createElement('div');
  controlsRow.className = 'option-row';
  const controlsLabel = document.createElement('span');
  controlsLabel.textContent = 'Controls';
  const controlsButton = document.createElement('button');
  controlsButton.type = 'button';
  controlsButton.className = 'wood-btn wood-btn-small';
  controlsButton.dataset.action = 'controls';
  controlsButton.dataset.testid = 'controls-open';
  controlsButton.textContent = 'Customize controls';
  controlsRow.append(controlsLabel, controlsButton);
  rows.append(controlsRow);
}

function mountControls(): void {
  for (const input of dialog.querySelectorAll<HTMLInputElement>('input[type="range"]')) {
    input.addEventListener('keydown', (event) => {
      if (SLIDER_KEYS.has(event.key)) {
        event.stopPropagation();
      }
    });
  }
}

function captureTestId(capture: CaptureState): string {
  return capture.index === null
    ? `add-${String(capture.player)}-${capture.action}-${capture.device}`
    : `binding-${String(capture.player)}-${capture.action}-${String(capture.index)}`;
}

function refreshControlsUi(focusTestId: string | null = null): void {
  if (menuScreen !== 'controls') {
    return;
  }
  returnFocusTestId = focusTestId;
  lastShownState = '';
  setOverlay();
  updateHUD();
}

function startCapture(next: CaptureState): void {
  pendingCapture = next;
  clearInputs();
  refreshControlsUi(captureTestId(next));
}

function finishCapture(binding: InputBinding | null): void {
  const capture = pendingCapture;
  if (capture === null) {
    return;
  }
  pendingCapture = null;
  if (binding !== null) {
    applyControlProfiles(
      setActionBinding(controlProfiles, capture.player, capture.action, binding, capture.index),
    );
  }
  clearInputs();
  refreshControlsUi(captureTestId(capture));
}

function openControls(): void {
  if (world.state !== 'menu' && world.state !== 'paused') {
    return;
  }
  menuScreen = 'controls';
  controlsPlayer = 0;
  pendingCapture = null;
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
}

function closeControls(): void {
  if (menuScreen !== 'controls') {
    return;
  }
  pendingCapture = null;
  menuScreen = 'options';
  returnFocusAction = 'controls';
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
}

function openOptions(): void {
  if (world.state !== 'menu' && world.state !== 'paused') {
    return;
  }
  menuScreen = 'options';
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
}

function closeOptions(): void {
  if (menuScreen !== 'options') {
    return;
  }
  menuScreen = 'modes';
  returnFocusAction = 'options';
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
}

function loadRoom(index: number, mode: Mode = world.mode, runKind: RunKind = world.runKind): void {
  recordHordeRunEnd();
  audio.reset();
  selectedMode = mode;
  selectedRunKind = runKind;
  selectedRoom = index;
  menuScreen = 'modes';
  try {
    world = createWorldForRun(runKind, index, mode, loadout, ruleSettings);
    clearInputs();
    accumulator = 0;
    lastShownState = '';
    pauseReason = '';
    setOverlay();
    updateHUD();
    audio.play('uiLaunch');
  } catch (error) {
    pauseReason = error instanceof Error ? error.message : String(error);
    world = createEmptyWorld(world.mode);
    selectedRunKind = 'campaign';
    world.state = 'error';
    lastShownState = '';
    setOverlay();
    updateHUD();
    if (__REVIEW_BUILD__) reviewPanel?.recordEvent('map-validation', pauseReason);
  }
}

function restartRoom(): void {
  if (__REVIEW_BUILD__) reviewPanel?.recordEvent('restart', `room=${String(world.room + 1)}`);
  loadRoom(world.room, world.mode, world.runKind);
}

// The test bridge is the only caller that replaces a world wholesale. Keep the
// same input/reset discipline as a normal room load.
function replaceWorld(next: World): void {
  recordHordeRunEnd();
  audio.reset();
  world = next;
  selectedMode = next.mode;
  selectedRunKind = next.runKind;
  selectedRoom = next.room;
  // Bridge scenarios can request a chassis; keep menu previews and touch
  // affordances in sync with the world the bridge installed.
  const first = next.players[0];
  if (first !== undefined) {
    loadout = [first.chassis ?? loadout[0], next.players[1]?.chassis ?? loadout[1]];
    mobile.setPlayerChassis(loadout[0]);
  }
  ruleSettings = cloneRules(next.rules);
  menuScreen = 'modes';
  clearInputs();
  accumulator = 0;
  lastShownState = '';
  pauseReason = '';
  setOverlay();
  updateHUD();
}

function showError(message: string, title = 'This map needs a fix'): void {
  recordHordeRunEnd();
  audio.reset();
  errorTitle = title;
  pauseReason = message;
  selectedRunKind = 'campaign';
  world = createEmptyWorld(world.mode);
  world.state = 'error';
  menuScreen = 'modes';
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
  if (__REVIEW_BUILD__) reviewPanel?.recordEvent('map-validation', message);
}

function isPlaying(world: World): boolean {
  return world.state === 'playing';
}

function pauseGame(reason = ''): void {
  if (world.state === 'playing') {
    pauseReason = reason;
    world.state = 'paused';
    clearInputs();
    accumulator = 0;
    setOverlay();
    if (__REVIEW_BUILD__) reviewPanel?.recordEvent('pause', reason || 'paused');
  }
}

function resumeGame(): void {
  if (world.state === 'paused') {
    menuScreen = 'modes';
    world.state = 'playing';
    pauseReason = '';
    clearInputs();
    accumulator = 0;
    setOverlay();
  }
}

function togglePause(): void {
  if (menuScreen === 'confirm') {
    cancelConfirmation();
  } else if (menuScreen === 'controls') {
    closeControls();
  } else if (menuScreen === 'options') {
    closeOptions();
  } else if (menuScreen === 'tanks') {
    closeTanks();
  } else if (menuScreen === 'levels') {
    closeLevelSelect();
  } else if (inDefeatReview()) {
    openDefeatDetails();
  } else if (world.state === 'playing') {
    pauseGame();
  } else if (world.state === 'paused') {
    resumeGame();
  }
}

// Esc and pad B back out of the current screen. Playing still pauses (handled
// before this), and paused resumes; end-of-room screens return to the title.
function menuBack(): void {
  if (menuScreen === 'confirm') {
    cancelConfirmation();
    return;
  }
  if (menuScreen === 'controls') {
    closeControls();
    return;
  }
  if (menuScreen === 'options') {
    closeOptions();
    return;
  }
  if (menuScreen === 'tanks') {
    closeTanks();
    return;
  }
  if (menuScreen === 'levels') {
    closeLevelSelect();
    return;
  }
  if (world.state === 'paused') {
    resumeGame();
    return;
  }
  if (world.state === 'error') {
    if (!bootFailed) {
      showMenu();
    }
    return;
  }
  if (world.state === 'cleared' || world.state === 'defeat' || world.state === 'completed') {
    showMenu();
  }
}

function handleEscape(): void {
  if (pendingCapture !== null) {
    finishCapture(null);
    return;
  }
  if (world.state === 'playing') {
    pauseGame();
    return;
  }
  menuBack();
}

function showMenu(): void {
  recordHordeRunEnd();
  audio.reset();
  menuScreen = 'modes';
  selectedMode = 'coop';
  selectedRunKind = 'campaign';
  selectedRoom = 0;
  try {
    world = createWorld(0, 'coop', loadout, ruleSettings);
    world.state = 'menu';
    pauseReason = '';
  } catch (error) {
    world = createEmptyWorld('coop');
    world.state = 'error';
    pauseReason = error instanceof Error ? error.message : String(error);
  }

  lastShownState = '';
  clearInputs();
  accumulator = 0;
  setOverlay();
  updateHUD();
}

function toggleDebug(): void {
  debugEnabled = !debugEnabled;
  debugOutput.hidden = !debugEnabled;
  updateHUD();
}

function openLevelSelect(mode: Mode, runKind: RunKind = 'campaign', preferredRoom?: number): void {
  const maps = mapsForKind(runKind);
  const current =
    preferredRoom ??
    (world.runKind === runKind &&
    Number.isInteger(world.room) &&
    world.room >= 0 &&
    world.room < maps.length
      ? world.room
      : 0);
  const room = validRoomOrFirst(checksForKind(runKind), current);
  selectedRunKind = runKind;
  selectedMode = mode;
  selectedRoom = room;
  menuScreen = 'levels';
  levelPreviewKey = '';
  // The picker is a view over the current world, not a replacement for it.
  // Keep the paused session and audio engine alive while browsing.
  lastShownState = '';
  clearInputs();
  accumulator = 0;
  setOverlay();
  updateHUD();
}

function openTanks(from: 'levels' | 'modes'): void {
  tanksReturnScreen = from;
  menuScreen = 'tanks';
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
}

function closeTanks(): void {
  menuScreen = tanksReturnScreen;
  returnFocusAction = 'tanks';
  lastShownState = '';
  clearInputs();
  setOverlay();
  updateHUD();
}

function pickTank(playerIndex: number, chassis: ChassisId): void {
  const next: [ChassisId, ChassisId] = [loadout[0], loadout[1]];
  if (playerIndex === 0 || playerIndex === 1) next[playerIndex] = chassis;
  loadout = next;
  mobile.setPlayerChassis(loadout[0]);
  lastShownState = '';
  setOverlay();
  updateHUD();
}

function updateLevelWindow(focusSelected = false, revealSelected = false): void {
  if (menuScreen !== 'levels') {
    return;
  }
  const list = document.getElementById('levelList');
  if (list === null) {
    return;
  }

  const rows = [...list.querySelectorAll<HTMLButtonElement>('.lrow')];
  const firstRow = rows[0];
  const rowHeight = firstRow?.getBoundingClientRect().height ?? 40;
  const gap = Number.parseFloat(getComputedStyle(list).rowGap) || 6;
  const maps = mapsForKind(selectedRunKind);
  const checks = checksForKind(selectedRunKind);
  levelWindowRows = visibleRowCount(list.clientHeight, rowHeight, gap);

  let selectedRow: HTMLButtonElement | undefined;
  for (const row of rows) {
    const index = Number(row.dataset.room);
    const isSelected = index === selectedRoom;
    row.classList.toggle('lrow--selected', isSelected);
    row.setAttribute('aria-pressed', String(isSelected));
    if (isSelected) {
      selectedRow = row;
    }
  }

  const counter = document.getElementById('levelCounter');
  if (counter !== null) {
    counter.textContent = `${String(selectedRoom + 1)} / ${String(maps.length)}`;
  }

  const tanksText = tanksLabel(loadout, selectedMode);
  const preview = document.getElementById('levelPreview');
  const launchLabel = launchLabelForSelection();
  const previewKey = `${selectedRunKind}:${String(selectedRoom)}:${selectedMode}:${String(
    checks[selectedRoom]?.ok === false,
  )}:${launchLabel}:${loadout.join(',')}`;
  if (preview !== null && previewKey !== levelPreviewKey) {
    levelPreviewKey = previewKey;
    preview.innerHTML = levelPreviewMarkup({
      maps,
      mode: selectedMode,
      selectedRoom,
      checks,
      tanksLabel: tanksText,
      loadout,
      launchLabel,
      runKind: selectedRunKind,
    });
  }

  if (focusSelected) {
    selectedRow?.focus({ preventScroll: true });
  }
  if (revealSelected) {
    selectedRow?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

function selectLevel(index: number): void {
  const maps = mapsForKind(selectedRunKind);
  if (!Number.isInteger(index) || index < 0 || index >= maps.length) {
    return;
  }
  if (checksForKind(selectedRunKind)[index]?.ok === false) {
    return;
  }
  selectedRoom = index;
  updateLevelWindow(true, true);
  updateHUD();
}

function stepLevelSelection(delta: number): void {
  if (menuScreen !== 'levels') {
    return;
  }
  const next = stepRoomSelection(selectedRoom, delta, mapsForKind(selectedRunKind).length);
  if (next !== selectedRoom) {
    selectLevel(next);
  }
}

function menuSurface(): HTMLElement {
  return inDefeatReview() ? defeatReview : dialog;
}

function menuFocusables(): HTMLElement[] {
  return [
    ...menuSurface().querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'),
  ].filter((element) => element.getClientRects().length > 0);
}

function moveMenuFocus(delta: number): void {
  const items = menuFocusables();
  if (items.length === 0) {
    return;
  }
  const active = document.activeElement;
  const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const next =
    current === -1
      ? delta > 0
        ? 0
        : items.length - 1
      : (current + delta + items.length) % items.length;
  const target = items[next];
  target?.focus({ preventScroll: true });
  target?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

function adjustFocusedRange(delta: number): void {
  const active = document.activeElement;
  if (!(active instanceof HTMLInputElement) || active.type !== 'range') {
    return;
  }
  const step = Number.parseFloat(active.step) || 0.05;
  const min = Number.parseFloat(active.min);
  const max = Number.parseFloat(active.max);
  const lower = Number.isFinite(min) ? min : 0;
  const upper = Number.isFinite(max) ? max : 1;
  const next = Math.min(upper, Math.max(lower, active.valueAsNumber + step * delta));
  active.value = String(next);
  active.dispatchEvent(new Event('input', { bubbles: true }));
}

function tanksFocusables(): HTMLButtonElement[] {
  return [
    ...dialog.querySelectorAll<HTMLButtonElement>(
      '[data-action="tank-pick"], [data-action="tanks-done"], [data-action="tanks-back"]',
    ),
  ];
}

function tanksMove(direction: MenuDirection): void {
  const items = tanksFocusables();
  if (items.length === 0) return;
  const active = document.activeElement;
  const current = active instanceof HTMLButtonElement ? items.indexOf(active) : -1;
  const rowOf = (el: HTMLButtonElement): number => {
    const p = el.dataset.player;
    return p === '0' ? 0 : p === '1' ? 1 : 2;
  };
  const bottomActions = ['tanks-restart', 'tanks-done', 'tanks-back'] as const;
  const presentBottom = bottomActions.filter((action) =>
    items.some((item) => item.dataset.action === action),
  );
  const colOf = (el: HTMLButtonElement): number => {
    if (el.dataset.action !== 'tank-pick') {
      return Math.max(
        0,
        presentBottom.indexOf(el.dataset.action as (typeof bottomActions)[number]),
      );
    }
    const chassis = el.dataset.chassis;
    if (chassis !== undefined && isChassisId(chassis)) {
      return Math.max(0, CHASSIS_ORDER.indexOf(chassis));
    }
    return 0;
  };
  const cur = current >= 0 ? items[current] : items[0];
  if (cur === undefined) return;
  const row = rowOf(cur);
  const col = colOf(cur);
  const rows = [...new Set(items.map(rowOf))].sort((a, b) => a - b);
  const rowIndex = Math.max(0, rows.indexOf(row));
  let targetRow = row;
  let targetCol = col;
  if (direction === 'up') targetRow = rows[Math.max(0, rowIndex - 1)] ?? row;
  else if (direction === 'down') targetRow = rows[Math.min(rows.length - 1, rowIndex + 1)] ?? row;
  else if (direction === 'left') targetCol = Math.max(0, col - 1);
  else targetCol = Math.min(CHASSIS_ORDER.length - 1, col + 1);
  const target =
    items.find((el) => rowOf(el) === targetRow && colOf(el) === targetCol) ??
    items.find((el) => rowOf(el) === targetRow) ??
    cur;
  target.focus({ preventScroll: true });
  target.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  if ((direction === 'left' || direction === 'right') && target.dataset.action === 'tank-pick') {
    target.click();
  }
}

function menuDirection(direction: MenuDirection): void {
  if (world.state === 'playing') {
    return;
  }
  if (inDefeatReview()) {
    if (direction === 'up' || direction === 'left') {
      moveMenuFocus(-1);
    } else {
      moveMenuFocus(1);
    }
    return;
  }
  if (menuScreen === 'levels') {
    if (direction === 'up') {
      stepLevelSelection(-1);
    } else if (direction === 'down') {
      stepLevelSelection(1);
    } else if (direction === 'left') {
      stepLevelSelection(-levelWindowRows);
    } else {
      stepLevelSelection(levelWindowRows);
    }
    return;
  }
  if (menuScreen === 'tanks') {
    tanksMove(direction);
    return;
  }
  if (direction === 'up') {
    moveMenuFocus(-1);
  } else if (direction === 'down') {
    moveMenuFocus(1);
  } else {
    adjustFocusedRange(direction === 'left' ? -1 : 1);
  }
}

function confirmMenu(): void {
  if (world.state === 'playing') {
    return;
  }
  if (menuScreen === 'levels') {
    // Activation follows focus, like a mouse click. Room rows select only;
    // the explicit launch button is the single way to start a room.
    const active = document.activeElement;
    if (active instanceof HTMLButtonElement && dialog.contains(active)) {
      active.click();
    }
    return;
  }
  const surface = menuSurface();
  const active = document.activeElement;
  if (active instanceof HTMLElement && surface.contains(active)) {
    active.click();
    return;
  }
  surface.querySelector<HTMLButtonElement>('.wood-btn-green, button')?.click();
}

function requestConfirmation(
  next: Confirmation,
  returnScreen: 'levels' | 'modes' | 'tanks',
  focusAction: string,
): void {
  confirmation = next;
  confirmationReturnScreen = returnScreen;
  confirmationFocusAction = focusAction;
  menuScreen = 'confirm';
  lastShownState = '';
  clearInputs();
  accumulator = 0;
  setOverlay();
  updateHUD();
}

function cancelConfirmation(): void {
  confirmation = null;
  menuScreen = confirmationReturnScreen;
  returnFocusAction = confirmationFocusAction;
  confirmationFocusAction = null;
  lastShownState = '';
  clearInputs();
  accumulator = 0;
  setOverlay();
  updateHUD();
}

function acceptConfirmation(): void {
  const pending = confirmation;
  confirmation = null;
  menuScreen = confirmationReturnScreen;
  if (pending === null) {
    lastShownState = '';
    setOverlay();
    updateHUD();
    return;
  }
  if (pending.kind === 'launch') {
    loadRoom(pending.room, pending.mode, pending.runKind);
    return;
  }
  if (pending.kind === 'tanks-restart') {
    restartRoom();
    return;
  }
  showMenu();
}

function closeLevelSelect(): void {
  menuScreen = 'modes';
  // Returning to a live or finished room lands back on the control that opened
  // the picker; on the title it returns to the triggering mode button.
  returnFocusAction = world.state === 'menu' ? levelTriggerAction : 'levels';
  lastShownState = '';
  clearInputs();
  accumulator = 0;
  setOverlay();
  updateHUD();
}

function launchSelectedLevel(): void {
  if (menuScreen !== 'levels') {
    return;
  }
  if (checksForKind(selectedRunKind)[selectedRoom]?.ok === false) {
    return;
  }
  if (world.state === 'paused') {
    requestConfirmation(
      {
        kind: 'launch',
        room: selectedRoom,
        mode: selectedMode,
        runKind: selectedRunKind,
      },
      'levels',
      'launch',
    );
    return;
  }
  loadRoom(selectedRoom, selectedMode, selectedRunKind);
}

function act(action: string, actionButton?: HTMLButtonElement): void {
  if (action === 'coop' || action === 'solo') {
    levelTriggerAction = action;
    openLevelSelect(action, 'campaign');
  } else if (action === 'horde-solo') {
    levelTriggerAction = action;
    openLevelSelect('solo', 'horde');
  } else if (action === 'horde-coop') {
    levelTriggerAction = action;
    openLevelSelect('coop', 'horde');
  } else if (action === 'level') {
    selectLevel(Number(actionButton?.dataset.room));
    dialog
      .querySelector<HTMLButtonElement>('[data-action="launch"]')
      ?.focus({ preventScroll: true });
  } else if (action === 'launch') {
    launchSelectedLevel();
  } else if (action === 'back-modes') {
    closeLevelSelect();
  } else if (action === 'levels') {
    levelTriggerAction = 'levels';
    openLevelSelect(world.mode, world.runKind);
  } else if (action === 'tanks') {
    openTanks(menuScreen === 'levels' ? 'levels' : 'modes');
  } else if (action === 'tanks-done' || action === 'tanks-back') {
    closeTanks();
  } else if (action === 'tanks-restart') {
    requestConfirmation({ kind: 'tanks-restart' }, 'tanks', 'tanks-restart');
  } else if (action === 'fullscreen') {
    void mobile.toggleFullscreen().then(() => {
      syncFullscreenButtons();
    });
  } else if (action === 'tank-pick') {
    const player = Number(actionButton?.dataset.player);
    const chassis = actionButton?.dataset.chassis;
    if ((player === 0 || player === 1) && chassis !== undefined && isChassisId(chassis)) {
      pickTank(player, chassis);
      // pickTank re-renders the dialog; the clicked node is detached. Focus the
      // new card so keyboard/pad Left/Right can keep walking the row.
      dialog
        .querySelector<HTMLButtonElement>(
          `[data-action="tank-pick"][data-player="${String(player)}"][data-chassis="${chassis}"]`,
        )
        ?.focus({ preventScroll: true });
    }
  } else if (action === 'confirm-cancel') {
    cancelConfirmation();
  } else if (action === 'confirm-accept') {
    acceptConfirmation();
  } else if (action === 'style') {
    cycleTheme();
  } else if (action === 'controls') {
    openControls();
  } else if (action === 'controls-back') {
    closeControls();
  } else if (action === 'controls-player') {
    controlsPlayer = actionButton?.dataset.player === '1' ? 1 : 0;
    pendingCapture = null;
    clearInputs();
    refreshControlsUi(`controls-p${String(controlsPlayer + 1)}`);
  } else if (action === 'controls-scheme') {
    applyControlProfiles(
      withProfileField(controlProfiles, controlsPlayer, (profile) => ({
        ...profile,
        movementScheme: cycleMovementScheme(profile.movementScheme),
      })),
    );
    clearInputs();
    refreshControlsUi('controls-scheme');
  } else if (action === 'controls-device') {
    applyControlProfiles(
      withProfileField(controlProfiles, controlsPlayer, (profile) => ({
        ...profile,
        device: cycleDevice(profile.device),
      })),
    );
    clearInputs();
    refreshControlsUi('controls-device');
  } else if (action === 'controls-capture' || action === 'controls-add') {
    const actionName = actionButton?.dataset.actionName;
    if (actionName !== undefined && isActionName(actionName)) {
      const player: PlayerIndex = actionButton?.dataset.player === '1' ? 1 : 0;
      const device = actionButton?.dataset.device === 'gamepad' ? 'gamepad' : 'keyboard';
      const rawIndex = actionButton?.dataset.index;
      const index = action === 'controls-add' || rawIndex === undefined ? null : Number(rawIndex);
      startCapture({ player, action: actionName, index, device });
    }
  } else if (action === 'controls-remove') {
    const actionName = actionButton?.dataset.actionName;
    const player: PlayerIndex = actionButton?.dataset.player === '1' ? 1 : 0;
    const index = Number(actionButton?.dataset.index);
    if (actionName !== undefined && isActionName(actionName) && Number.isInteger(index)) {
      applyControlProfiles(removeActionBinding(controlProfiles, player, actionName, index));
      clearInputs();
      refreshControlsUi(`add-${String(player)}-${actionName}-keyboard`);
    }
  } else if (action === 'controls-reset') {
    const which = actionButton?.dataset.player;
    pendingCapture = null;
    if (which === 'all') {
      applyControlProfiles(resetAllControls());
    } else {
      applyControlProfiles(resetPlayerControls(controlProfiles, which === '1' ? 1 : 0));
    }
    clearInputs();
    refreshControlsUi(
      which === 'all' ? 'controls-reset-all' : `controls-reset-p${which === '1' ? '2' : '1'}`,
    );
  } else if (action === 'options') {
    openOptions();
  } else if (action === 'back') {
    closeOptions();
  } else if (action === 'sound') {
    void sound.toggle().then(() => {
      audioControls.sync();
    });
  } else if (action === 'trails') {
    setVisualOptions({ ...visualOptions, shellTrails: !visualOptions.shellTrails });
  } else if (action === 'halo-guides') {
    setVisualOptions({ ...visualOptions, haloGuides: !visualOptions.haloGuides });
  } else if (action === 'friendly-fire') {
    setRuleSettings({
      ...ruleSettings,
      friendlyFire: nextFriendlyFireMode(ruleSettings.friendlyFire),
    });
  } else if (action === 'easy-p1') {
    setRuleSettings({
      ...ruleSettings,
      easyMode: [nextEasyModeSetting(ruleSettings.easyMode[0]), ruleSettings.easyMode[1]],
    });
  } else if (action === 'easy-p2') {
    setRuleSettings({
      ...ruleSettings,
      easyMode: [ruleSettings.easyMode[0], nextEasyModeSetting(ruleSettings.easyMode[1])],
    });
  } else if (action === 'resume') {
    resumeGame();
  } else if (action === 'defeat-details') {
    openDefeatDetails();
  } else if (action === 'retry') {
    restartRoom();
  } else if (action === 'next' && world.state === 'cleared') {
    loadRoom(world.room + 1);
  } else if (action === 'replay') {
    loadRoom(0);
  } else if (action === 'menu') {
    if (bootFailed) {
      return;
    }
    if (world.state === 'paused') {
      requestConfirmation({ kind: 'menu' }, 'modes', 'menu');
    } else {
      showMenu();
    }
  }
}

function updateHUD(): void {
  const choosingLevel =
    menuScreen === 'levels' || (menuScreen === 'confirm' && confirmationReturnScreen === 'levels');
  const shownRoom = choosingLevel ? selectedRoom : world.room;
  const shownRunKind = choosingLevel ? selectedRunKind : world.runKind;
  const maps = mapsForKind(shownRunKind);
  const map = maps[shownRoom];
  const hordeHud = choosingLevel ? null : hordeHudModel(world);
  setText(
    roomName,
    hordeHud !== null ? `Wave ${String(hordeHud.wave)}` : (map?.name ?? 'Unknown room'),
  );

  const shownMode = choosingLevel ? selectedMode : world.mode;
  if (hud.dataset.mode !== shownMode) {
    hud.dataset.mode = shownMode;
  }
  if (hud.dataset.runKind !== shownRunKind) {
    hud.dataset.runKind = shownRunKind;
  }

  if (choosingLevel) {
    const gates = gateCountForMap(map);
    if (shownRunKind === 'horde') {
      setText(roomInfo, `Arena ${String(shownRoom + 1)} / ${String(maps.length)}`);
      setText(roomEnemies, `${String(gates)} ${gates === 1 ? 'gate' : 'gates'} · endless waves`);
    } else {
      const counts = map === undefined ? { solo: 0, coop: 0 } : enemyCounts(map.grid);
      const enemies = selectedMode === 'solo' ? counts.solo : counts.coop;
      setText(roomInfo, `Room ${String(shownRoom + 1)} / ${String(maps.length)}`);
      setText(roomEnemies, `${String(enemies)} ${enemies === 1 ? 'enemy' : 'enemies'}`);
    }
    waveIcons.innerHTML = '';
    hordeBanner.hidden = true;
  } else if (hordeHud !== null) {
    setText(roomInfo, map?.name ?? 'Horde arena');
    setText(roomEnemies, hordeHud.countsText);
    if (waveIcons.innerHTML !== hordeHud.icons) {
      waveIcons.innerHTML = hordeHud.icons;
    }
    const banner = hordeHud.banner;
    if (banner === null) {
      hordeBanner.hidden = true;
    } else {
      hordeBanner.hidden = false;
      setText(hordeBannerTitle, banner.title);
      setText(hordeBannerNote, banner.note);
      if (hordeBannerIcons.innerHTML !== banner.icons) {
        hordeBannerIcons.innerHTML = banner.icons;
      }
      hordeProgressFill.style.width = `${String(Math.round(banner.progress * 100))}%`;
    }
  } else {
    const remaining = world.enemies.filter((enemy) => enemy.alive).length;
    setText(roomInfo, `Room ${String(world.room + 1)} / ${String(MAPS.length)}`);
    setText(roomEnemies, `${String(remaining)} ${remaining === 1 ? 'enemy' : 'enemies'} left`);
    waveIcons.innerHTML = '';
    hordeBanner.hidden = true;
  }

  for (let index = 0; index < 2; index += 1) {
    const player = world.players[index];
    const pill = hudPlayers[index];
    if (pill === undefined) continue;

    if (player === undefined) {
      if (!pill.hidden) pill.hidden = true;
      renderHudStatus(index, undefined, world);
      continue;
    }
    if (pill.hidden) pill.hidden = false;

    const keyText = keyboardHint(profileFor(controlProfiles, index === 0 ? 0 : 1));
    const slot = gamepadSlot(index, world.mode, mobile.enabled, controlProfiles.swapPads);
    const pad = slot === null ? undefined : gamepads.assigned[slot];
    const deviceText =
      index === 0 && mobile.enabled
        ? 'Touch P1 + keyboard'
        : pad === undefined
          ? `${keyText} · keyboard · no gamepad`
          : `${keyText} + Pad ${String(pad.index + 1)}`;
    setAttr(pill, 'data-device', deviceText);
    setAttr(pill, 'title', pad?.id ?? 'Keyboard');
    renderHudStatus(index, player, world);
  }

  if (debugEnabled) {
    const tankLines = [...world.players, ...world.enemies]
      .map(
        (tank) =>
          `${tank.id.toUpperCase()} (${tank.x.toFixed(1)}, ${tank.y.toFixed(1)}) HP ${String(tank.hp)}${tank.alive ? '' : ' OUT'}`,
      )
      .join('\n');
    debugOutput.textContent = `ROOM ${String(world.room + 1)} · ${world.state.toUpperCase()} · t ${world.time.toFixed(2)}\nSHELLS ${String(world.shells.length)} · shots ${String(world.shots)} · bounces ${String(world.bounces)}\n${tankLines}`;
  }
}

const audioControls = createAudioControls(audio, settings, clearInputs);
const audioActivation = new AbortController();
function activateAudio(event: Event): void {
  if (event.isTrusted) void audio.unlock();
}
app.addEventListener('pointerdown', activateAudio, {
  capture: true,
  signal: audioActivation.signal,
});
app.addEventListener('keydown', activateAudio, { capture: true, signal: audioActivation.signal });
window.addEventListener('pagehide', (event) => {
  clearInputs();
  pauseGame('Page hidden — resume when ready.');
  if (!event.persisted) {
    audioControls.remove();
    audioActivation.abort();
    audio.dispose();
  }
});

function onActionClick(event: MouseEvent): void {
  const target = event.target;
  if (!(target instanceof Element)) {
    return;
  }

  const actionButton = target.closest('button[data-action]');
  if (!(actionButton instanceof HTMLButtonElement)) {
    return;
  }

  const action = actionButton.dataset.action;
  if (action !== undefined) {
    audio.play('uiClick');
    act(action, actionButton);
  }
}

dialog.addEventListener('click', onActionClick);
defeatReview.addEventListener('click', onActionClick);

dialog.addEventListener('input', (event) => {
  const target = event.target;
  if (!(target instanceof HTMLInputElement)) {
    return;
  }
  if (target.dataset.controlsDeadzone !== undefined) {
    const player: PlayerIndex = target.dataset.controlsDeadzone === '1' ? 1 : 0;
    clearInputs();
    applyControlProfiles(setProfileDeadzone(controlProfiles, player, target.valueAsNumber));
  } else if (target.dataset.controlsTrigger !== undefined) {
    const player: PlayerIndex = target.dataset.controlsTrigger === '1' ? 1 : 0;
    clearInputs();
    applyControlProfiles(setProfileTriggerThreshold(controlProfiles, player, target.valueAsNumber));
  }
});

dialog.addEventListener('change', (event) => {
  const target = event.target;
  if (target instanceof HTMLInputElement && target.dataset.controlsSwap !== undefined) {
    clearInputs();
    applyControlProfiles({ ...controlProfiles, swapPads: target.checked });
    refreshControlsUi('controls-swap');
  }
});

window.addEventListener(
  'keydown',
  (event) => {
    if (pendingCapture === null || pendingCapture.device !== 'keyboard') {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
    if (event.repeat) {
      return;
    }
    if (event.code === 'Escape') {
      finishCapture(null);
      return;
    }
    finishCapture({ kind: 'key', code: event.code });
  },
  true,
);
window.addEventListener(
  'keyup',
  (event) => {
    if (pendingCapture === null || pendingCapture.device !== 'keyboard') {
      return;
    }
    event.preventDefault();
    event.stopImmediatePropagation();
  },
  true,
);

function containTabFocus(container: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') {
    return;
  }
  const items = [
    ...container.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled)'),
  ].filter((element) => element.getClientRects().length > 0);
  if (items.length === 0) {
    return;
  }
  const active = document.activeElement;
  const current = active instanceof HTMLElement ? items.indexOf(active) : -1;
  const next = event.shiftKey
    ? current <= 0
      ? items.length - 1
      : current - 1
    : current === -1 || current === items.length - 1
      ? 0
      : current + 1;
  event.preventDefault();
  items[next]?.focus({ preventScroll: true });
  items[next]?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
}

dialog.addEventListener('keydown', (event) => {
  containTabFocus(dialog, event);
});
defeatReview.addEventListener('keydown', (event) => {
  containTabFocus(defeatReview, event);
});

pauseButton.addEventListener('click', () => {
  audio.play('uiClick');
  togglePause();
  pauseButton.blur();
});

stage.addEventListener('pointerdown', (event) => {
  if (event.target === canvas || event.target === stage) {
    focusGame();
  }
});

window.addEventListener('blur', () => {
  clearInputs();
  pauseGame('Focus lost — resume when you are ready.');
});

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    clearInputs();
    pauseGame('Tab hidden — the tabletop is waiting.');
  }
});

app.addEventListener('focusout', (event) => {
  // Moving focus between the arena and the app's own controls (Pause, Menu,
  // audio settings) does not lose the game: those controls handle their own
  // actions. Only focus leaving the app should pause.
  const next = event.relatedTarget;
  if (next instanceof Node && app.contains(next)) {
    return;
  }
  queueMicrotask(() => {
    if (!ownsFocus()) {
      clearInputs();
      pauseGame('Game focus lost — resume when ready.');
    }
  });
});

keyboard.attach({
  isFocused: ownsFocus,
  isPlaying: () => world.state === 'playing',
  onPause: handleEscape,
  onRetry: () => {
    if (canTriggerSharedRetry(world)) {
      restartRoom();
    }
  },
  onDebug: toggleDebug,
});

window.addEventListener('keydown', (event) => {
  if (!ownsFocus() || world.state === 'playing') {
    return;
  }
  if (menuScreen === 'levels') {
    if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
      event.preventDefault();
      stepLevelSelection(event.code === 'ArrowUp' ? -1 : 1);
      return;
    }
    if (event.code === 'ArrowLeft' || event.code === 'ArrowRight') {
      event.preventDefault();
      stepLevelSelection(event.code === 'ArrowLeft' ? -levelWindowRows : levelWindowRows);
      return;
    }
    // Enter keeps native button activation: a room row selects and moves focus
    // to the launch button; only the launch button starts a room.
    return;
  }
  if (menuScreen === 'tanks') {
    if (
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight'
    ) {
      event.preventDefault();
      const dir =
        event.code === 'ArrowUp'
          ? 'up'
          : event.code === 'ArrowDown'
            ? 'down'
            : event.code === 'ArrowLeft'
              ? 'left'
              : 'right';
      menuDirection(dir);
    }
    return;
  }
  if (inDefeatReview()) {
    if (
      event.code === 'ArrowUp' ||
      event.code === 'ArrowDown' ||
      event.code === 'ArrowLeft' ||
      event.code === 'ArrowRight'
    ) {
      event.preventDefault();
      moveMenuFocus(event.code === 'ArrowUp' || event.code === 'ArrowLeft' ? -1 : 1);
    }
    return;
  }
  if (event.code === 'ArrowUp' || event.code === 'ArrowDown') {
    event.preventDefault();
    moveMenuFocus(event.code === 'ArrowUp' ? -1 : 1);
  }
});

const handleResize = (): void => {
  mobile.clear();
  renderer.resize();
  reviewPanel?.refreshLayout();
  if (menuScreen === 'levels') {
    updateLevelWindow();
  }
};
const resizeObserver = new ResizeObserver(handleResize);
resizeObserver.observe(canvas);
window.addEventListener('resize', handleResize);

const levelResizeObserver = new ResizeObserver(() => {
  updateLevelWindow();
});
levelResizeObserver.observe(dialog);

let previousTime: number | null = null;

function frame(timestamp: number): void {
  const now = timestamp / 1000;
  const raw = previousTime === null ? 0 : now - previousTime;
  previousTime = now;

  pollGamepads();
  setOverlay();

  let simulationSteps = 0;
  let simMs = 0;
  let renderMs = 0;
  let hudMs = 0;
  let clamped = false;
  const shouldMeasure = __REVIEW_BUILD__ && reviewPanel !== undefined;

  if (!manualClock && world.state === 'playing') {
    accumulator += Math.min(CONFIG.maxFrameTime, Math.max(0, raw));
    let count = 0;

    const simStart = shouldMeasure ? performance.now() : 0;
    while (accumulator >= CONFIG.fixedStep && count < CONFIG.maxSteps && isPlaying(world)) {
      audio.consume(
        advanceWorld(
          world,
          CONFIG.fixedStep,
          world.players.map((_, index) => readCommand(index)),
        ),
      );
      accumulator -= CONFIG.fixedStep;
      count += 1;
    }
    if (shouldMeasure) simMs = performance.now() - simStart;

    if (count === CONFIG.maxSteps) {
      accumulator = 0;
      clamped = true;
    }
    simulationSteps = count;
  } else {
    accumulator = 0;
  }

  setOverlay();
  const renderStart = shouldMeasure ? performance.now() : 0;
  renderer.render(world, debugEnabled);
  if (shouldMeasure) renderMs = performance.now() - renderStart;
  const hudStart = shouldMeasure ? performance.now() : 0;
  updateHUD();
  if (shouldMeasure) hudMs = performance.now() - hudStart;
  if (__REVIEW_BUILD__) {
    reviewPanel?.recordFrame({
      timestamp,
      world,
      simulationSteps,
      simMs,
      renderMs,
      hudMs,
      clamped,
    });
  }
  requestAnimationFrame(frame);
}

function showAssetWarning(message: string): void {
  console.error(message);
  toast(message);
  if (__REVIEW_BUILD__) reviewPanel?.recordEvent('asset-warning', message);
}

const themeCache = new Map<string, Promise<PreparedTheme>>();
let themeRequest = 0;

function prepareThemeForId(id: string): Promise<PreparedTheme> {
  const cached = themeCache.get(id);
  if (cached !== undefined) {
    return cached;
  }
  const job = prepareThemeArtwork(getTheme(id));
  themeCache.set(id, job);
  void job.catch(() => {
    if (themeCache.get(id) === job) {
      themeCache.delete(id);
    }
  });
  return job;
}

function updateStyleButton(label = getTheme(selectedThemeId).label): void {
  const button = dialog.querySelector<HTMLButtonElement>('[data-testid="style-toggle"]');
  if (button !== null) {
    button.textContent = label;
  }
}

function updateVisualOptionButton(testId: string, label: string, pressed: boolean): void {
  const button = dialog.querySelector<HTMLButtonElement>(`[data-testid="${testId}"]`);
  if (button === null) {
    return;
  }
  button.textContent = label;
  button.setAttribute('aria-pressed', String(pressed));
}

function updateVisualOptionButtons(): void {
  updateVisualOptionButton(
    'trail-toggle',
    visualOptions.shellTrails ? 'Trails on' : 'Trails off',
    visualOptions.shellTrails,
  );
  updateVisualOptionButton(
    'halo-toggle',
    visualOptions.haloGuides ? 'Halo guides on' : 'Halo guides off',
    visualOptions.haloGuides,
  );
}

function setVisualOptions(next: VisualOptions): void {
  visualOptions = next;
  renderer.setVisualOptions(next);
  updateVisualOptionButtons();
  renderer.render(world, debugEnabled);
}

function refreshThemeDependentUi(): void {
  levelPreviewKey = '';
  waveIcons.innerHTML = '';
  hordeBannerIcons.innerHTML = '';
  if (menuScreen === 'levels') {
    updateLevelWindow(false, true);
  }
  updateHUD();
}

function applyPreparedTheme(theme: PreparedTheme): void {
  if (!renderer.setFloorPattern(theme.floorImage)) {
    throw new ThemeLoadError(
      `Could not apply style "${theme.label}" (${theme.id}): floor pattern unavailable.`,
    );
  }
  renderer.setWallImage(theme.wallImage);
  renderer.setCorkImages(theme.corkImages);
  renderer.setTankImages(theme.tankImages);
  renderer.setSpriteImages(theme.spriteImages);
  setActiveThemeId(theme.id);
  refreshThemeDependentUi();
  renderer.render(world, debugEnabled);
}

async function switchTheme(id: string): Promise<void> {
  const request = (themeRequest += 1);
  const target = getTheme(id);
  selectedThemeId = id;
  updateStyleButton(target.label);
  try {
    const prepared = await prepareThemeForId(id);
    if (request !== themeRequest) {
      return;
    }
    applyPreparedTheme(prepared);
    selectedThemeId = prepared.id;
    updateStyleButton(prepared.label);
  } catch (error) {
    if (request !== themeRequest) {
      return;
    }
    selectedThemeId = getActiveThemeId();
    updateStyleButton(getTheme(getActiveThemeId()).label);
    throw error;
  }
}

function cycleTheme(): void {
  const themes = getThemes();
  const index = themes.findIndex((theme) => theme.id === selectedThemeId);
  const next = themes[(index + 1) % themes.length] ?? themes[0];
  if (next === undefined) {
    return;
  }
  void switchTheme(next.id).catch((error: unknown) => {
    showAssetWarning(error instanceof Error ? error.message : String(error));
  });
}

// Prepare the starting style before the first frame so captures and gameplay
// never race the decode. A failure stops boot with a readable error screen.
let bootError: string | null = null;
try {
  const themeErrors = themeConfigErrors();
  if (themeErrors.length > 0) {
    throw new Error(`Invalid theme configuration:\n- ${themeErrors.join('\n- ')}`);
  }
  const initialTheme = startingTheme();
  const prepared = await prepareThemeForId(initialTheme.id);
  applyPreparedTheme(prepared);
  selectedThemeId = prepared.id;
} catch (error) {
  bootError = error instanceof Error ? error.message : String(error);
}
if (bootError !== null) {
  bootFailed = true;
  showError(bootError, 'Artwork could not start');
}

if (__TEST_BUILD__) {
  installTestBridge({
    afterStep: (events) => {
      audio.consume(events);
    },
    getWorld: () => world,
    replaceWorld,
    readCommands: () => {
      pollGamepads();
      return world.players.map((_, index) => readCommand(index));
    },
    takeClock: () => {
      manualClock = true;
      accumulator = 0;
    },
    sync: () => {
      setOverlay();
      updateHUD();
    },
    render: () => {
      renderer.render(world, debugEnabled);
    },
    clearInput: clearInputs,
    showError,
    setTheme: async (id) => {
      await switchTheme(id);
    },
    setVisualOptions: (options) => {
      setVisualOptions({ ...visualOptions, ...options });
    },
    showLevelSelect: (mode, runKind, room) => {
      levelTriggerAction = null;
      openLevelSelect(mode, runKind, room);
    },
    showOptions: () => {
      openOptions();
    },
    showControls: () => {
      openControls();
    },
    showTanks: () => {
      openTanks('modes');
    },
    showTanksRestartConfirm: () => {
      const first = world.players[0]?.chassis ?? 'striker';
      const second = world.players[1]?.chassis ?? 'striker';
      loadout = [first, second === 'mortar' ? 'striker' : 'mortar'];
      mobile.setPlayerChassis(loadout[0]);
      requestConfirmation({ kind: 'tanks-restart' }, 'tanks', 'tanks-restart');
    },
    showDefeatDetails: () => {
      openDefeatDetails();
    },
    primeHordeSessionBest: (best) => {
      hordeSessionBest = best;
    },
  });
}

renderer.resize();
reviewPanel?.refreshLayout();
setOverlay();
updateHUD();
renderer.render(world);
if (bootError === null) {
  requestAnimationFrame(frame);
}
