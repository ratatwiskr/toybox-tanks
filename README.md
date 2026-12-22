# Toybox Tanks

A small browser-based couch co-op tank game. Play solo or with two local players:
https://ratatwiskr.github.io/toybox-tanks/

Testing version (latest published playtest, may differ from main):
https://ratatwiskr.github.io/toybox-tanks-playtest/

The testing site shows the last selected branch deployment, not necessarily the
latest commit. Its `playtest-source.json` records the deployed source revision.

## Game

- Free movement, independently aimed turrets, and one-bounce shells.
- A tactile corkboard level picker after choosing solo or co-op.
- Destructible three-hit cork; permanent wooden walls keep ordinary bank-shot
  behavior.
- Sentries, chasing roamers, bank-shot bruisers, lobbing poms, mine-laying
  pranksters, and horde arenas with border gates.
- Keyboard controls, optional gamepad input, and a Tanks screen to choose
  Striker, Mortar, Bulwark, or Decoy per player (default Striker/Striker; solo
  uses P1). The `?tanks=striker,decoy` boot parameter can preselect a loadout.
- Striker lays a mine with `G` (P1), `/` (P2), pad X, or the touch button above
  the aim pad; press again to detonate it. One mine is active at a time.
- Mortar holds fire to charge and extend range, then releases to lob; a short tap
  lobs at minimum range. It cannot aim or fire while moving and is locked to the
  ground after each shot. It has no mine, so the touch mine button and HUD mine
  pips are hidden.
- Bulwark drives to aim a passive front bumper that deflects one direct shell
  from any party, then recharges. It keeps the Striker's movement and magazine,
  has no mines, and its own shells never bounce off walls. Arcs, poms, mines,
  and blasts bypass the bumper.
- Decoy is faster than Striker and has the Striker body without a turret. It
  cannot aim, fire, or lay mines, and enemy targeting prefers it as a player
  target. Use it to bait enemy fire into other enemies; existing ally-blocking
  and friendly-fire rules still apply.
- Static hosted and self-contained single-HTML releases.

Rules and tuning are in `docs/adr/`, `src/config.ts`, `src/sim/chassis.ts`, and
`src/sim/kinds.ts`. Rooms and horde arenas are in `src/sim/maps.ts`.

## Status and scope

Live branch, PR, CI, and deployment state is on GitHub and in
`docs/progress.md`. Completed work is summarized in `docs/history/`; see
`docs/README.md` for the documentation map. Formal visual-baseline approval is
deferred (ADR 0001).

## Mobile and tablet controls

Landscape touch controls and optional whole-game fullscreen are part of the
game. The separate playtest publisher is
https://github.com/ratatwiskr/toybox-tanks-playtest.

- Solo: Touch P1 uses the left pad to move and the right pad to drag-aim. Lift to
  retain heading without firing; a short tap fires once in the current direction.
  The separate round button above the right pad lays a mine, then detonates it on
  the next press. Mortar, Bulwark, and Decoy hide that button.
- Mixed co-op: enable Touch P1; the first assigned gamepad controls P2.
- Two-controller co-op: disable Touch P1; the gamepads use the ordinary P1/P2 slots.
- Gamepads: left stick moves, right stick aims, A/right trigger fires, Start pauses.
  Press a controller button if the browser has not exposed it yet.
- Portrait pauses mobile play. Rotate back and explicitly Resume. Fullscreen is
  optional; normal browser viewport play remains supported by the layout.
- Pads use device-edge side space. Disabling touch reclaims that space.

Historical mobile evidence is in `docs/history/merged-baselines-and-mobile-2026-11.md`.

## Development and verification

Node and npm are pinned through Volta; keep one npm lockfile. Initial setup
requires owner authorization; agents must respect `AGENTS.md` and its no-install
rule. Do not reinstall packages or browsers as a routine fix.

Commands are defined in `package.json`. The common ones:

- `npm run dev`: development without the test bridge.
- `npm run dev:test`: development with the deterministic test bridge.
- `npm run maps:check`: validate every room and arena, with ASCII authoring aids.
- `npm run verify:fast`: format, lint, typecheck, and unit tests.
- `npm run verify`: full sequential verification including release checks.
- `npm run test:browsers`: hosted release smoke in Chromium, Firefox, and WebKit.

Run browser suites sequentially. Do not modify the sandbox launchers; browser
cache paths and raw Playwright rules are in `AGENTS.md`. CI is authoritative;
hooks are convenience feedback. See `docs/verification.md` for procedures and
limits, and `docs/development-workflow.md` for screenshot capture/compare.

## Maps and configuration

Defaults live in `src/config.ts`; authored rooms, horde arenas, symbols, and
validation rules live in `src/sim/maps.ts`. Run `npm run maps:check` for the
full report and ASCII map aids. Validation is topology validation, not proof of
balance. Keep map errors stable and actionable.

## Releases and test bridge

- `npm run build`: hosted release plus the readable model-context artifact.
- `npm run build:single`: self-contained `dist-single/index.html`.
- `npm run build:test`: test-only `dist-test/`.
- `npm run test:release`: rebuild and smoke hosted, single-file, and context artifacts.

The single HTML runs through `file://` without external resources. Production
builds never install `window.__TOYBOX_TEST__`, including with `?test=1`. Test-mode
builds provide scenario loading, bounded manual ticks, snapshots, events,
rendering, and input clearing. See `src/test-bridge.ts` and the e2e bridge types.

## Browser, visual, and asset limitations

Local Firefox may fail before launch under nono with
`Sandbox: CanCreateUserNamespace() unshare(CLONE_NEWPID): EPERM` and
`Could not find profile folder.` This is not a pass. CI exercises Firefox on a
normal runner. Automated WebKit does not prove real Safari/iOS compatibility;
synthetic gamepads do not prove physical controller compatibility.

The development catalogue under `docs/visual-catalogue/current/` is
overwriteable evidence, not approved regression baselines. Do not auto-accept
screenshots or infer visual approval from passing tests. See
`docs/adr/0001-visual-gate-pending.md`.

Presentation uses bundled artwork/SVG layers with procedural fallback where
applicable; see `src/render/`, ADR 0005, and `docs/history/issue-58-art-svgs-2026-11.md`.
Never change collision geometry to fit artwork.

## Project layout

- `src/config.ts`: gameplay constants.
- `src/sim/`: DOM/Node-free state, maps, collision, and combat.
- `src/audio/`: optional audio session, event mapping, and controls.
- `src/render/`: read-only Canvas rendering and asset loading.
- `src/input/`: keyboard, gamepad, and touch command adapters plus mobile DOM wiring.
- `src/presentation/`: pure UI models and markup helpers.
- `src/main.ts`: application orchestration and UI.
- `tests/`: unit, architecture, browser, visual, and release checks.
- `reference/`: immutable original prototypes.
- `docs/`: architecture, verification, decisions, and progress.

Read `AGENTS.md`, `docs/README.md`, `docs/architecture.md`, and
`docs/verification.md` before editing.
