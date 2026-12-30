# Architecture

This document describes the shape of the game. It is deliberately small: plain
modules, plain data, explicit time, and one direction of dependency flow. Current
facts such as map contents, tuning values, and scene lists live in source; see
the [source lookup](README.md#look-up-current-facts-in-the-source).

Contents: [Dependency direction](#dependency-direction) ·
[Simulation contract](#simulation-contract) · [Modules](#modules) ·
[Guardrails](#guardrails) · [Test boundary](#test-boundary)

## Dependency direction

```text
config  ──►  sim  ──►  main (application orchestration)
                 └──►  render / input adapters
```

- `src/config.ts` owns immutable gameplay constants.
- `src/sim/` owns gameplay state and rules. It must not import adapters,
  rendering, UI, or application composition, and it must not touch DOM or Node
  globals.
- `src/render/` reads world state and draws it. It never mutates gameplay.
- `src/input/` turns real input into commands. It never mutates gameplay directly.
- `src/audio/` owns the optional audio session and UI sound controls; it never
  decides gameplay.
- `src/main.ts` owns the browser lifecycle: menus, the mode-to-level-select flow,
  pause/retry, the RAF loop, the fixed timestep, HUD, and wiring adapters to the
  simulation. Level choice is application UI state; the simulation world starts
  only when a room is launched.

The sim TypeScript project enforces the DOM-free boundary at compile time.
ESLint enforces it at lint time with restricted globals, restricted imports, and
restricted properties. See `tsconfig.sim.json` and the ESLint config.

## Simulation contract

- State is plain data (`World`, `Tank`, `Shell`, `Wall`, `Bumper`, `Mine`, `Pom`,
  `Effect`, and related types in `src/sim/types.ts`) with no hidden engine objects.
- Time is explicit: `stepWorld(world, dt, commands)` advances the world by `dt`
  seconds. Simulation code must not read wall-clock time, schedule callbacks, or
  poll devices.
- Input is explicit: each player receives a `Command` describing movement, turret
  turn, aim, fire, secondary-weapon, optional charged-shot cancel, and optional
  tank-drive (`{ throttle, steer }`) intent. The input adapter owns key state;
  the simulation owns results. Player chassis come from `src/sim/chassis.ts`;
  tap/hold charge, post-launch ground lock, gesture discard, hull heading
  (`Tank.hullAngle`), and Bulwark bumper cooldown are per-tank sim state, not
  command fields. When `Command.drive` is present, the sim steers the hull at
  `CONFIG.hullTurnSpeed`, keeps the turret's hull-relative offset by taking the
  hull delta, and moves along the hull; without it directional movement is
  unchanged. Per-player control profiles (`src/input/bindings.ts`) own keyboard
  and gamepad bindings, device mode, movement scheme, deadzone, trigger
  threshold, conflict queries, and versioned local storage; adapters read the
  active profiles and emit the same `Command`. A weaponless chassis (Decoy) drives
  and updates its hull heading, but ignores turret aim, turn, fire, and alt
  commands and never creates a shell, mine, or arc.
- Collision is swept and earliest-hit: shells travel their full distance per step,
  bounce off a permanent wall while their bounce budget allows, and are removed on
  the next contact, an ambiguous corner, or leaving the arena. Fresh shots sweep muzzle travel so they never appear beyond a nearby wall. An alive Bulwark's
  passive hull-front bumper can deflect one eligible direct shell after owner
  grace, preserving ownership and spending the shell's bounce, then cools down.
  Deflection keeps the flat-plate normal when it clears the tank circle and uses
  the contact radial normal for grazing or overlapping contacts, placing the
  shell just outside the contact circle so it cannot re-hit in the same step.
  A shell that starts inside shell-expanded terrain reports a conservative
  ambiguous terrain contact and is removed instead of tunnelling through it.
  Arcs, poms, mines, and blasts bypass it. Rubber bumper props reflect shells
  without spending the shell's wall bounce or the world bounce count; consecutive
  bumper hits reset on a wall bounce and are capped to prevent loops, and bumpers
  are solid terrain for movement, line of sight, and aim. Mines, Lobber poms, and
  player Mortar arcs share one `explodeBlast` path with a pre-blast
  terrain/line-of-sight snapshot; `arcLandingPoint` is the single pure landing
  calculation used by both launch and preview. Rendering only reads these results.
- Enemy kinds are deterministic: fixed sentries keep nearest-visible-player
  targeting, roamers chase within vision, bruisers search one-bounce bank paths,
  lobbers arc poms to predicted landing points, and pranksters flee and lay mines.
  Pranksters retreat after laying and keep their patrol and flee paths clear of
  their own live mines. All use bounded turning, telegraphs, and no ambient
  decisions. Enemy player
  targeting prefers an eligible lure chassis (Decoy) over other players, then
  nearest as before; existing vision, line-of-sight, bank, ally-blocking, and
  friendly-fire rules are unchanged, and dead lures do not attract.
- Feedback is state: spark/poof, shell-cancel, ricochet, and layered explosion
  effects age inside `stepWorld`, and the event log is bounded. Rendering reads
  them; simulation owns them.
- Randomness comes only from the world's seeded numeric `rngState`, advanced by
  `nextRandom(world)` and reset with the world. No `Math.random`, clock, or
  injected closure participates in simulation state.
- The world state machine is `menu → playing ⇄ paused → cleared/defeat →
completed`, plus `error` for invalid startup maps. `stepWorld` only advances
  while `playing`.
- Outcomes commit once. A same-tick defeat takes precedence over victory, and
  committing an outcome clears combat shells. After defeat, the arena stays
  frozen and visible behind a compact review panel; the full defeat dialog or
  horde summary opens only on explicit request.
- Session rule options live in `World.rules` (`src/sim/rules.ts`): per-player
  easy mode (extra hits or full invulnerability with hit feedback) and friendly
  fire (On, Off, self-hit redirect, or a short shooter freeze). Defaults stay
  ADR 0006. World creation applies the options to player tanks; changing Options
  during a paused session updates the live world without replacing it; restart
  resets world state while keeping the session rules. `shellContactEffect`
  shares same-faction contact rules between shell sweeps and shell priority.
  Freeze blocks movement, aim, and fire as sim state, not in `Command`.
- Each player's dashed aim guide is limited to the configured shot budget per
  room (`Tank.aimLineShots`); a new world or restart resets it, and Mortar charge
  previews still draw. The dashed guide's reflected bounce preview is shown only
  for direct-shot chassis that can bounce off a wall or a rubber bumper; Mortar
  has no direct shell and shows no reflected preview. Striker and Mortar have
  mine slots; mine stock and recharge follow `src/sim/chassis.ts` and
  `src/sim/kinds.ts`. An armed mine
  triggers on proximity to any living vehicle regardless of faction; arming
  mines stay inert. Decoy has no turret, aim guide, weapons, or mines; enemy
  targeting prefers an eligible visible Decoy as its player target.
- Co-op revive is explicit sim state (`World.reviveUsed`,
  `Tank.reviveProgress`) with no command-field or adapter changes. After player
  movement and before enemy/projectile advancement, the sim accumulates a
  proximity hold, restores a dead tank at its wreck pose once per room, and
  applies a short `invuln` damage gate. Wrecks stay visible, non-solid, and
  non-targetable; leaving range pauses progress, and a fresh world clears all of
  it. See ADR 0008.
- Repeated command sequences from an identical world must produce equivalent state.
- Horde mode is a separate `World.runKind: 'campaign' | 'horde'` with
  `World.horde: HordeState | null` and declared border gates in `World.gates`,
  while `GameState` stays unchanged. A live horde run remains `playing` and
  advances through deterministic phases, ending only in `defeat`. The wave
  director in `src/sim/horde.ts` owns phases, gate choice, a bounded spawn queue,
  the active enemy cap, and run stats using the existing seeded RNG; wave clear
  requires both an empty queue and no living wave enemies, and same-step defeat
  wins before wave clear. Alive vehicles are solid in every mode: tanks block each
  other and push apart without collision damage. Sentries step clear of horde
  gate entries, moving enemies steer around allies, and direct enemy fire waits
  while an ally blocks the shot line. Co-op wave-end revival shares tank
  restoration with campaign revive but never spends `reviveUsed`; solo never
  revives. Intermission keeps movement/aim but blocks fire/alt/Mortar gestures
  until released. Run stats are sim-owned: kills by enemy kind count every
  destroyed enemy, while player kills and downs are credited through the attack
  owner id; presentation only formats these values.

## Themes

- `content/themes/<id>/svg/*.svg` holds SVG overrides keyed by built-in asset
  filename; omitted files come from the built-in `default` theme. There is no
  `theme.json` or manifest: the folder name is the id, the Style label is derived
  from the id, and a theme folder needs an `svg/` folder with files. Theme
  folders are eagerly bundled and validated by `src/render/theme-validation.ts`
  in both Vite config and the runtime registry; runtime validation errors are
  shown on the boot error screen instead of crashing module load.
- `VITE_STARTING_THEME` selects the starting theme at build time. Runtime theme
  preparation (`src/render/theme-runtime.ts`) derives its tank, cork, sprite, and
  wall asset lists from the asset manifest and loads and decodes every theme
  asset before the renderer applies the theme synchronously. Failed switches keep
  the old theme; a failed starting theme stops boot with a readable error.
- The floor tile lives at `src/assets/svg/floor.svg`. A theme may override it
  with `svg/floor.svg`, which may use any positive square `viewBox`; equal
  positive root `width` and `height` set the repeat `tileSize`. The default
  floor derives its tile size the same way, and the SVG root is sized before
  decode. `validateFloorGeometry` in `src/render/svg-validation.ts` owns the
  shared floor geometry contract for build-time theme validation and runtime
  floor loading. Direct shells also have bounce-state manifest assets
  (`shell-player-bounced.svg`, `shell-p2-bounced.svg`,
  `shell-enemy-bounced.svg`) that themes may override like any other built-in
  filename; the built-in bounced art carries a distinct bounce cue, and the
  renderer selects bounced art from the shell's bounce state. The renderer has
  no procedural artwork fallbacks: missing art draws no artwork while overlays
  and guides stay canvas-drawn. Renderer-side shell trails draw beneath shell
  sprites and skip shells whose art is missing. Shell trails and halo overlays
  are presentation-only switches in `src/render/visual-options.ts`; Options
  exposes them as session toggles and they never change simulation state.
- Tank SVGs need a direct child `<g id="turret">` layer; optional `#hull`,
  `#windup-key`, and `#clamps` layers are not required. Tank SVGs must not
  contain `<style>` elements because tank art is also inlined as menu/HUD icons;
  use presentation attributes or `style` attributes instead. Other manifest
  assets keep the default `viewBox` and may use any internal shapes, groups,
  gradients, or styles allowed by SVG validation. See ADR 0015 and ADR 0016.

## Modules

| Module                                                                                                        | Responsibility                                                                                                                           |
| ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `src/config.ts`                                                                                               | Logical arena size, fixed step, movement, combat, and timing defaults.                                                                   |
| `src/sim/chassis.ts`                                                                                          | Player chassis stats, default loadout, mine constants, bumper and Mortar tuning, ground-lock timing.                                     |
| `src/sim/bulwark.ts`                                                                                          | Hull-heading updates, front-arc bumper qualification, readiness, and reflection normal.                                                  |
| `src/sim/types.ts`                                                                                            | Shared plain-data types for factions, commands, tanks, shells, mines, poms, world.                                                       |
| `src/sim/enemy-registry.ts`                                                                                   | Declarative enemy symbol and definition registry.                                                                                        |
| `src/sim/rules.ts`                                                                                            | Session easy-mode and friendly-fire settings, live world updates, and shooter freeze helper.                                             |
| `src/sim/maps.ts`                                                                                             | Map validation, reachability, spawn and enemy-kind placement rules, and map exports.                                                     |
| `src/sim/map-data.ts`                                                                                         | Authored campaign grids and horde arenas as plain data ordered by difficulty.                                                            |
| `src/sim/rng.ts`                                                                                              | Deterministic world RNG advanced in place.                                                                                               |
| `src/sim/kinds.ts`                                                                                            | Enemy-kind tuning and mine constants.                                                                                                    |
| `src/sim/nav.ts`                                                                                              | Structural tile-center pathing, patrols, and flee paths.                                                                                 |
| `src/sim/ballistics.ts`                                                                                       | Bruiser bank solutions plus pure Mortar arc range and landing-point helpers.                                                             |
| `src/sim/collision.ts`                                                                                        | Ray/AABB and ray/circle tests, earliest wall, reflection, tank movement, line of sight.                                                  |
| `src/sim/combat.ts`                                                                                           | Firing, muzzle sweep, shared blast/damage, shells, mines, bounded advancement.                                                           |
| `src/sim/enemies.ts`                                                                                          | Per-kind enemy brains: sentry, roamer, bruiser, lobber, and prankster; lure-first player targeting.                                      |
| `src/sim/horde.ts`                                                                                            | Horde phases, wave composition/cadence, gate selection, spawn queue/cap, and run stats.                                                  |
| `src/sim/poms.ts`                                                                                             | Lobber pom and player Mortar arc flight, landing, blast, and cork damage.                                                                |
| `src/sim/feedback.ts`                                                                                         | Bounded event log plus spark/poof, shell-cancel, and layered explosion effects.                                                          |
| `src/sim/world.ts`                                                                                            | Entity creation, room loading, shared-revive hold/completion, outcome commits, fixed-step orchestration.                                 |
| `src/render/renderer.ts`                                                                                      | DPR-aware Canvas rendering, aim/first-bounce guide, effects, optional shell trails and halo overlays; read-only canvas surface.          |
| `src/render/visual-options.ts`                                                                                | Presentation-only visual switches (`shellTrails`, `haloGuides`) shared by app, renderer, and test bridge.                                |
| `src/render/themes.ts`, `theme-runtime.ts`, `theme-validation.ts`, `svg-sources.ts`, `svg-validation.ts`      | Theme registry, eager SVG/theme globs, theme and SVG validation, atomic style preparation, and active-style lookup.                      |
| `src/render/assets.ts`, `asset-manifest.ts`, `asset-data.ts`, `svg-loader.ts`, `floor.ts`, `canvas-size.ts`   | Bundled asset validation, SVG decode/cache, per-style asset loading, floor pattern, and canvas sizing.                                   |
| `src/audio/assets.ts`, `events.ts`, `session.ts`, `browser.ts`, `silent.ts`, `controls.ts`, `sound-toggle.ts` | Audio asset mapping, event-to-sound mapping, optional session, controls, and silent build mode.                                          |
| `src/input/bindings.ts`                                                                                       | Versioned per-player control profiles, defaults, validation, storage, conflicts, labels, and reset helpers.                              |
| `src/input/routing.ts`                                                                                        | Gamepad slot assignment with touch-P1 and pad-swap rules, and movement-scheme projection.                                                |
| `src/input/keyboard.ts`                                                                                       | Profile-driven key bindings, held-key state, focus/overlay guards, command sampling.                                                     |
| `src/input/gamepad.ts`                                                                                        | Pad assignment, profile-driven buttons/sticks, deadzones, stick/keyboard precedence, capture edges, Start, menu navigation.              |
| `src/presentation/controls-panel.ts`                                                                          | Controls screen markup: player tabs, binding slots, conflict summary, sliders, swap, resets.                                             |
| `src/input/touch.ts`                                                                                          | Touch move/aim gestures, tap-to-fire, configurable hold-fire, and edge-triggered secondary-button state.                                 |
| `src/input/mobile.ts`                                                                                         | Compact touch layout, secondary button, fullscreen toggle, play-only dismissible portrait hint, and hold-fire options.                   |
| `src/presentation/level-select.ts`                                                                            | Pure level-select row, scrollable-list, preview markup (including the horde enemy legend), and blueprint-preview SVG generation.         |
| `src/presentation/level-list.ts`                                                                              | Pure row-count and selection-step helpers for the scrolling room list.                                                                   |
| `src/presentation/unit-icons.ts`                                                                              | Inline enemy vehicle SVG markup and shared chassis silhouettes for menus and summaries; root-only sizing and CSS-variable player colors. |
| `src/presentation/body-heading.ts`                                                                            | Presentation-only body heading tracking.                                                                                                 |
| `src/presentation/hud-model.ts`                                                                               | Pure HUD state for chassis-specific shell/mine/cooldown and dead/revive readouts.                                                        |
| `src/presentation/horde-hud.ts`                                                                               | Pure horde HUD/banner models, named wave composition icons, and structured defeat summary markup.                                        |
| `src/presentation/defeat-review.ts`                                                                           | Pure defeat review model and markup for the frozen-field panel.                                                                          |
| `src/presentation/tanks-select.ts`                                                                            | Pure Tanks-screen markup and chassis selection.                                                                                          |
| `src/test-bridge.ts`                                                                                          | Test-build-only scenarios, bounded manual ticks, copied snapshots, events, rendering.                                                    |
| `src/main.ts`                                                                                                 | Menus, overlays, HUD, defeat review surface, pause/retry, RAF loop, fixed-step accumulator, input composition.                           |

## Guardrails

Guardrails are requirements, not suggestions:

- Strict TypeScript across focused projects (`app`, `sim`, `tooling`, `unit`,
  `e2e`, `fixtures`), with no unchecked indexed access, exact optional
  properties, and no unused code. Project files are `tsconfig.*.json`.
- The sim project has minimal libraries and no DOM or Node types.
- ESLint's type-checked strict config bans `any`, unsafe operations, non-null
  assertions, inline config, and unhandled union variants.
- Sim-specific ESLint rules ban browser/Node globals, adapter/UI imports, and
  ambient `Math.random`/`Date.now`/`performance.now`.
- `tests/architecture/guardrails.test.ts` lints positive and negative fixtures
  with `ignore: false` and asserts exact rule IDs. Negative fixtures are excluded
  from normal linting so they cannot poison the maintained tree.
- The unit test project includes DOM types only so renderer tests can supply a
  structural fake canvas and prove rendering is read-only. The simulation project
  remains DOM-free.
- Release builds do not install deterministic test hooks. `__TEST_BUILD__` is a
  compile-time constant replaced by Vite; only the `test` mode installs the
  bridge. Both production release suites assert `window.__TOYBOX_TEST__` is
  absent even with `?test=1`.

## Test boundary

`src/test-bridge.ts` is an application-layer module: it composes simulation
helpers, scenarios, and a narrow host interface supplied by `src/main.ts`. It
does not leak the mutable world, accepts only validated scenario names/options and
bounded tick counts, and returns copied snapshots. Taking the clock disables RAF
simulation while leaving rendering and HUD updates active, so there is exactly
one simulation time owner. Scenario changes reuse the same input/reset discipline
as normal room loads.

## Scope and history

This document describes current behavior. Migration gates, early baselines, and
completed plan series are historical; see `docs/history/` and git history. Do not
add speculative architecture from those records.
