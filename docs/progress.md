# Toybox Tanks — current progress

Updated: 2026-12-24

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/122-customize-controls` (based on `main` after #129 merged the #124
mine-trigger fix): issue #122 "Customize controls" (ADR 0014).

- Per-player control profiles in `src/input/bindings.ts`: keyboard/gamepad action
  bindings with multiple bindings per action, bindable keyboard Mortar cancel,
  device mode, movement scheme, per-player deadzone and trigger threshold, pad
  swap, conflict queries, versioned `localStorage` persistence with defensive
  fallback, and Reset P1/P2/All.
- Keyboard and gamepad adapters read active profiles and capture bindings through
  the existing listeners and single poll loop. Gamepad capture suppresses
  pause/menu edges and re-arms neutral on exit.
- Controls screen (`src/presentation/controls-panel.ts`) opens from Options with
  P1/P2 tabs, binding slots/add/remove, conflict badges, sliders, pad swap,
  scheme/device toggles, and resets. HUD/title keyboard hints derive from active
  profiles.
- Tank movement scheme uses optional `Command.drive`; the sim rotates the hull,
  carries the hull delta into the turret for a stable hull-relative offset,
  applies turret aim/turn on top, and keeps directional movement unchanged.
  Mortar driving restrictions, Decoy steering, and Bulwark hull facing follow.
- Unit coverage in `tests/unit/controls.test.ts`; focused browser coverage in
  `tests/e2e/controls.spec.ts`; visual scene `ui-controls` registered in
  `tests/visual/catalogue-support.ts`.

## Next action

Owner: review branch `feat/122-customize-controls`, playtest keyboard/gamepad
rebinding, tank scheme, and touch-P1 mixed co-op, and apply GitHub/PR updates.
Because this is a visual change, extract a fresh screenshot baseline with
`npm run capture:visual:baseline` after comparing and reviewing `ui-controls`
and the Options/title changes.

## Open items

- Full visual comparison/baseline capture and non-Chromium browser suites
  (`test:browsers`) were not run here; see Verification.
- Physical gamepad rebinding, trigger thresholds, disconnect/reconnect, pad swap,
  and shared-keyboard rollover remain manual hardware checks.
- Existing release fullscreen review hit-test flake after `context.spec.ts`
  under sandbox Chromium remains unresolved (see history); not retested here.
- Multi-Prankster rooms can still lose a Prankster to another Prankster's mine
  under full friendly fire (see history).
- Old `.tmp/` logs, handoffs, and `.tmp/github/` drafts are still piled up and
  can be cleaned up.

## Verification

Local evidence on 2026-12-24 (working tree on `feat/122-customize-controls`;
workspace Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- `npm run test:coverage` — exit 0 (simulation coverage thresholds met).
- `npx vitest run tests/unit/controls.test.ts` — exit 0 (profile defaults,
  corrupt storage fallback, conflicts, resets, routing, keyboard/gamepad capture
  and rebinding, gamepad neutral guard, tank-scheme sim).
- Chromium browser checks with a temporary sandbox-flags config (removed after
  the run): `tests/e2e/controls.spec.ts` — exit 0; `tests/e2e/gamepad.spec.ts`
  — exit 0; `tests/e2e/input-ownership.spec.ts` — exit 0; focused
  `tests/e2e/menu-layout.spec.ts` (options/controls layout, Back placement,
  normal-case, options rows) — exit 0; focused `tests/e2e/smoke.spec.ts`
  (options/sound and keyboard focus wrap) — exit 0.
- Not run: full `test:e2e`, `test:release`, `test:browsers`, `verify`,
  `maps:check` (no map changes), full visual comparison/baseline capture, and
  non-Chromium browser suites.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`/headless shell `156.0.8078.4`. See `docs/verification.md` and
`AGENTS.md` for the durable procedure and guardrails.
