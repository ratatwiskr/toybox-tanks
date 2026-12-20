# Toybox Tanks

A small browser-based couch co-op tank game. Play solo or with two local players:
https://ratatwiskr.github.io/toybox-tanks/

Testing version (latest published playtest, may differ from main):
https://ratatwiskr.github.io/toybox-tanks-playtest/

The testing site shows the last selected branch deployment, not necessarily the
latest commit. Its `playtest-source.json` records the deployed source revision.

- Free movement, independently aimed turrets, and one-bounce shells (Bulwark-fired
  shells do not bounce).
- Twenty rooms on a difficulty curve, from First Bounce to Second Chance.
- A tactile corkboard level select: after choosing solo or co-op, pick any room
  blueprint and roll out.
- Destructible three-hit cork in later rooms; permanent wooden walls retain
  ordinary bank-shot behavior.
- Sentries, chasing roamers, bank-shot bruisers, lobbing poms, and mine-laying
  pranksters.
- Keyboard controls, optional two-gamepad input, and a Tanks screen to choose
  Striker, Mortar, or Bulwark per player (default Striker/Striker; solo uses P1).
  The `?tanks=striker,bulwark` boot parameter can preselect a loadout.
- Striker: `G` (P1) / `/` (P2), pad X, or the touch button above the aim pad lays
  a mine; press again to detonate it. One mine is active at a time.
- Mortar: hold fire to charge and extend range, then release to lob; a short tap
  lobs at minimum range. It cannot aim or fire while moving and is locked to the
  ground for 1.25 s after each shot. It has no mine, so the touch mine button and
  HUD mine pips are hidden.
- Bulwark: drive to aim the passive 90° front bumper, which deflects one direct
  shell from any party, then recharges for 3.5 s. It keeps the same speed and
  2-shell magazine as Striker, has no mines (no `G`/`/` mine; touch mine button
  and HUD mine pips hidden), and its own shells never bounce off walls. Arcs,
  poms, mines, and blasts bypass the bumper. It uses ordinary press-to-fire and
  keeps the optional touch hold-fire setting.
- Static hosted and self-contained single-HTML releases.

## Status and scope

The TypeScript migration, PR #14's automatic map borders, the cork feature, and
the issue #38 campaign are implemented. Replacement PR #19 was squash-merged into
main as `5bec29e3ba4a2779286da406dba0ce113e94dba7` on 2026-11-08. Original PR #15
was closed without merging; its conflicted stack was replaced, not left as
pending implementation. The current enemy-variety branch adds roamers, bruisers,
lobbers, pranksters, mines, a player secondary weapon, and rooms 16–19, and
varies enemy placement in the existing rooms; it is not merged yet. See
`docs/progress.md` for current state and `docs/history/` for merged-work evidence.

Procedural cork is intentional; ADR 0002 records the decision. SVG integration
is not pending work. Historical migration/reconstruction handoffs are not active
assignments. Gate E is not declared complete.

The owner reported successful cork playtesting in the VS Code internal browser.
Visual regression and comprehensive visual coverage of cork states are separate
work; no screenshot baselines are approved here.

## Mobile and tablet controls (PR #17)

Landscape touch controls and optional whole-game fullscreen are part of main
through PR #17 (`dd2ac51`), with the iPhone fullscreen fallback from #46
(`9c4197f`). The separate playtest publisher is
https://github.com/ratatwiskr/toybox-tanks-playtest.

- Solo: Touch P1 uses the left pad to move and the right pad to drag-aim. Lift to
  retain heading without firing; a short tap fires once in the current direction.
  The separate round button above the right pad lays a mine, then detonates it on
  the next press. With Mortar, holding fire charges range for a lob and that mine
  button is hidden. Bulwark also hides that button and uses press-to-fire.
- Mixed co-op: enable Touch P1; the first assigned gamepad controls P2.
- Two-controller co-op: disable Touch P1; the gamepads use the ordinary P1/P2 slots.
- Gamepads: left stick moves, right stick aims, A/right trigger fires, Start pauses.
  Press a controller button if the browser has not exposed it yet.
- Portrait pauses mobile play. Rotate back and explicitly Resume. Fullscreen is
  optional; normal browser viewport play remains supported by the layout.
- Pads use device-edge side space. Disabling touch reclaims that space.

On 2026-11-08 the owner reported that the latest mobile state playtested well,
including acceptance of the revised layout. Exact tested SHA/browser/device were
not supplied. This is not proof of every tablet/controller combination. Historical
mobile evidence is in `docs/history/merged-baselines-and-mobile-2026-11.md`; current
work is in `docs/progress.md`.

## Development and verification

Node `24.22.2` and npm `11.19.1` are pinned through Volta. Keep one npm lockfile.
Initial setup requires owner authorization; agents must respect `AGENTS.md` and
its no-install rule. Do not reinstall packages or browsers as a routine fix.

- `npm run dev`: development without the test bridge.
- `npm run dev:test`: development with the deterministic test bridge.
- `npm run typecheck`: all focused TypeScript projects.
- `npm run lint`: maintained tree, zero warnings.
- `npm run format:check`: non-mutating Prettier check.
- `npm run test:unit`: unit and architecture tests.
- `npm run maps:check`: validate every room and print errors, warnings, and ASCII authoring aids.
- `npm run test:coverage`: coverage with explicit thresholds.
- `npm run test:e2e`: Chromium browser suite.
- `npm run test:visual`: unapproved candidate screenshot capture.
- `npm run verify:fast`: format, lint, typecheck, and unit tests.
- `npm run verify`: full sequential verification including release checks.
- `npm run test:browsers`: hosted Chromium, Firefox, and WebKit release smoke.

Run browser suites sequentially. The sandbox launchers set
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` (read-only by
default; install browsers outside the sandbox). Commands run outside a launcher
should use that same path. Do not modify the launchers. CI is authoritative;
hooks are convenience feedback. See `docs/verification.md` for exact procedures.

## Maps and configuration

Defaults live in `src/config.ts`; rooms live in `src/sim/maps.ts`. Author exactly
`22 × 11` interior cells: `#` permanent wall, `C` cork, `.` floor, `1`/`2` player
spawns, and `S` sentry, `R` roamer, `B` bruiser, `L` lobber, or `M` prankster.
Lowercase `r`/`b`/`l`/`m` are co-op-only variants; solo spawns uppercase symbols
only. The loader adds the solid perimeter outside the authored interior,
retaining the `24 × 13` arena. Outermost authored cells are interior.

Validation rejects wrong dimensions, unknown symbols, invalid spawns, a missing
or mismatched co-op enemy count, an unreachable spawn 2, empty or duplicate room
names, empty hints or hints over 120 characters, and enemies within three
Chebyshev tiles of a spawn. It warns about enemies with spawn line-of-sight and
enemies sealed behind cork. Intact cork may initially block a route;
cleared-terrain reachability is required. Run `npm run maps:check` for the full
report plus an ASCII map with `x` unreachable and `!` spawn-sight markers. This
is topology validation, not a guarantee of balance. Keep map errors stable and
actionable.

## Releases and test bridge

- `npm run build`: hosted `dist/`.
- `npm run build:single`: self-contained `dist-single/index.html`.
- `npm run build:test`: test-only `dist-test/`.
- `npm run test:release`: rebuild and smoke hosted and single-file releases.

The single HTML runs through `file://` without external resources. Production
builds never install `window.__TOYBOX_TEST__`, including with `?test=1`. Test-mode
builds provide scenario loading, bounded manual ticks, snapshots, events,
rendering, and input clearing. Manual ticks own simulation time while RAF
continues rendering. See `src/test-bridge.ts` and the e2e bridge types.

## Browser, visual, and asset limitations

Local Firefox may fail before launch under nono with
`Sandbox: CanCreateUserNamespace() unshare(CLONE_NEWPID): EPERM` and
`Could not find profile folder.` This is not a pass. CI exercises Firefox on a
normal runner. Automated WebKit does not prove real Safari/iOS compatibility;
synthetic gamepads do not prove physical controller compatibility.

`test:visual` captures candidates in `test-results/visual-candidates/`, not
approved regression baselines. Do not auto-accept screenshots or infer visual
approval from passing tests. See `docs/adr/0001-visual-gate-pending.md`.

Cork is drawn procedurally. The `wood-warm` floor from the supplied asset pack is
integrated; walls, tanks, turrets, and shells still use procedural art, and broader
adoption is separate under `docs/asset-integration-plan.md`. Never change collision
geometry to fit artwork.

## Project layout

- `src/config.ts`: gameplay constants.
- `src/sim/`: DOM/Node-free state, maps, collision, and combat.
- `src/render/`: read-only Canvas rendering.
- `src/input/`: keyboard, gamepad and touch command adapters plus mobile DOM wiring.
- `src/main.ts`: application orchestration and UI.
- `tests/`: unit, architecture, browser, visual-candidate, and release checks.
- `reference/`: immutable original prototypes.
- `docs/`: architecture, verification, decisions, and progress.

Read `AGENTS.md`, `docs/architecture.md`, and `docs/verification.md` before editing.
