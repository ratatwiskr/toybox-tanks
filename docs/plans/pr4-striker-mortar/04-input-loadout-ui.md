# 04 — Input, loadout, HUD, menus, bridge

**Goal:** wire the new sim into playable controls and UI. Keep input abstraction clean: devices emit `Command`, sim interprets by chassis.

## Depends on

Slices 01–03 (chassis, mine rules, mortar sim, events).

**Playtest follow-ups:** the owner's 2026-12-17 notes are partitioned in
[`PLAYTEST-FOLLOWUPS.md`](./PLAYTEST-FOLLOWUPS.md) into slice `04b` (sim rules), slice 05
(visuals) and `FUTURE-IDEAS.md`. Do not pull them into this slice; finish and commit the UI
work listed below as its own coherent slice.

## Design principle (input abstraction)

- **Do not add device-specific command semantics.** `Command` stays `{x,y,turn,fire,aim?,alt?}`.
- Keyboard/gamepad/touch all produce `fire` boolean. Sim owns gesture meaning (tap/hold) via `fireHeld/firePrev`. This means no control-type branching in sim and no new command fields.
- Device-specific code is limited to: physical mapping (which button => `fire`/`alt`), touch affordances (mine button visibility, hold-fire option forcing), and labels.
- Touch already fits: a tap produces a 1-tick `fire` pulse (`pendingShot`) => Mortar tap (<0.25s). A held aim stick produces continuous `fire` (`holdFiring`) => Mortar charge; release => `fire` false => lob. Striker keeps existing auto-repeat. This is the key simplification: one boolean, two interpretations.

**Accepted interpretation:** if the touch aim stick drops below the hold threshold, `fire` becomes false; for a Mortar that is a release (so >=0.25s held means lob, <0.25s means tap). This is intentional and consistent with "release fires" (D9) — document in code comment near touch adapter/mortar mapping. Do not add a second gesture path for touch.

## Scope

### Loadout / app state (`src/main.ts`)

- `let loadout: Loadout = ['striker','striker']` (in-memory). Parse `?tanks=striker,mortar` (invalid entries ignored, fall back per slot).
- Pass loadout to every `createWorld(...)` call used for gameplay (restart, room load, scenario setup as needed).
- Changing loadout never mutates live world; takes effect on next `createWorld`.

### Gesture discard hooks

- Add `discardGestures(world)` (sim) and call it when: pause is triggered during playing, focus loss/hidden-tab/rotate-to-portrait/controller-disconnect/controls-changed clear-input pauses, and any input-clear path that would otherwise create a fake release. Do not call after `createWorld` (createTank initializes safely).
- `clearInputs()` should also clear transient touch/keyboard/gamepad state as today; gesture discard is a sim-side safety net.

### Touch (`src/input/touch.ts`, `src/input/mobile.ts`)

- Force hold-fire enabled when selected chassis for P1 is Mortar (or when any touch-controlled slot is Mortar; P1 only today). In Options show note: hold-to-fire forced for Mortar. Do not break Striker setting.
- Mine button: visible + "Lay mine" aria when Striker; hidden/disabled when Mortar. (`alt` does nothing for Mortar anyway, but hide to avoid confusion.)
- Keep tap/hold behavior; verify no double-fire pulse weirdness (existing pendingShot + holdFiring logic).
- Mobile controls need access to current selected P1 chassis (or a "mortar mode" flag) from app state.

### Keyboard/gamepad

- No mapping changes. F/Enter/A/RT = fire, G/`/`/X = alt. Ensure menu navigation supports Tanks screen (D-pad/stick/confirm/back already generic).

### HUD (`src/index.html`, `src/main.ts`, `src/styles.css`, `src/mobile.css`)

- Replace hearts span with chassis label (`Striker`/`STR`, `Mortar`/`MTR`, compact by viewport/stage). Keep P1/P2 dot + DISABLED.
- Striker: 2 shell pips; recharge fill via CSS var `--fill` (0-1) on next pip.
- Mortar: show cooldown meter bar (ready/full, fills during cooldown). Hide shell/mine pips as appropriate.
- Mine pips for Striker: up to 2 glyphs, spent dimmed.
- Tooltip/data-aim: Striker `Turret ↑ · 0° · shells 2/2 · mines 2/2`; Mortar `Turret ↑ · 0° · lob ready` / `lob 0.9s`.
- Extract pure `presentation/hud-model.ts` for formatting; `updateHUD` applies model.
- Layout check: 844x390 and 640x300, both pills, no overlap with room pill/menu button.

### Menus (`src/main.ts`, `src/presentation/level-select.ts`, new `src/presentation/tanks-select.ts`)

- Add menu screen `tanks` (extend `MenuScreen`). Tanks screen markup in `presentation/tanks-select.ts` (pure function) with unit tests.
- Rows: P1, P2 (hide P2 in solo). Radio-group semantics (`role=radiogroup`/`radio`, `aria-checked`). Cards show label, short description, small inline SVG silhouette in player color.
- Duplicates allowed. No warning.
- Focus: initial selected card in P1 row; Up/Down moves rows+Done; Left/Right moves within cards; Enter/pad A selects; Esc/pad B returns. Left/Right must not adjust ranges.
- `Done` returns to `tanksReturnScreen` (`levels` or `modes` as needed) and restores focus.
- Entry points: Level-select toolbar button `Tanks: Striker · Mortar` / solo `Tank: Striker`; Room cleared / Defeat / Completed add `Swap tanks`/`Tanks` button. Pause has no Tanks button.
- Level select preview includes selected loadout text.

### Bridge (`src/test-bridge.ts`)

- Scenario options: `chassis?: Loadout`.
- Snapshot: per-player `chassis`, `mines`, `fireHeld`, `cooldown` (and ammo where relevant).
- Scenarios for visual/catalogue: `tanks`, `mine-chain`, `mortar-charge` (as needed by slice 05).
- Keep bridge test-build only.

## Tests

- `hud-model.test.ts` pure formatting.
- `tanks-select.test.ts` markup/ARIA/solo/duplicates.
- Update `level-select.test.ts` for chip.
- Update menu-session/menu-layout/hud-layout e2e for new screen/buttons.
- Touch/mobile tests: mine button hidden for Mortar, forced hold-fire behavior.
- Input ownership e2e: focus loss during charge discards gesture.
- Gamepad/keyboard smoke: existing mappings unchanged.

## Session workflow

- Continue on the PR 4 feature branch. Commit locally with `Refs #83`.
- Tick checklist before ending session; record verification evidence.

## Checklist

- [x] Loadout state + `?tanks=` parsing + all `createWorld` call sites wired
- [x] `discardGestures` called on pause/clear/focus-loss/hidden-tab paths
- [x] Touch mine visibility + hold-fire forced for Mortar + aria/labels
- [x] HUD model + layout (STR/MTR, pips, mine pips, cooldown meter)
- [x] Tanks screen + menu entries/focus/escape (no Pause entry)
- [x] Bridge snapshot/options/scenarios updated
- [x] Tests updated; `npm run verify:fast` recorded

Evidence (implemented in PR4 UI commits; final green recorded on branch): `npm run verify:fast` exit 0 at `378057d` and again at `e9e3a30` after the follow-up shell/clamp fix (`.tmp/verify-fast-shell-clamps2.log`, 56 files / 511 tests). Full `CI=1 npm run verify` exit 0 at `378057d` (see `docs/progress.md`).

## Done when

- Can select chassis in UI, boot with `?tanks=`, play both chassis with keyboard/pad/touch mappings.
- Pause/blur during Mortar charge leaves no stray arc/cooldown.
- `npm run verify:fast` green.
