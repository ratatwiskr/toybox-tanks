# Architecture

This document describes the intended shape of the migrated game. It is deliberately
small: plain modules, plain data, explicit time, and one direction of dependency flow.

## Dependency direction

```text
config  ──►  sim  ──►  main (application orchestration)
                 └──►  render / input adapters
```

- `src/config.ts` owns immutable gameplay constants.
- `src/sim/` owns gameplay state and rules. It must not import adapters, rendering, UI,
  or application composition, and it must not touch DOM or Node globals.
- `src/render/` reads world state and draws it. It never mutates gameplay.
- `src/input/` turns real input into commands. It never mutates gameplay directly.
- `src/main.ts` owns the browser lifecycle: menus, the mode-to-level-select flow,
  pause/retry, the RAF loop, the fixed timestep, HUD, and wiring adapters to the
  simulation. Level choice is application UI state; the simulation world still starts only
  when a room is launched.

`tsconfig.sim.json` enforces the DOM-free boundary at compile time. ESLint enforces it
at lint time with restricted globals, restricted imports, and restricted properties.

## Simulation contract

- State is plain data (`World`, `Tank`, `Shell`, `Wall`, `Bumper`, `Mine`, `Pom`, `Effect`)
  with no hidden engine objects.
- Time is explicit: `stepWorld(world, dt, commands)` advances the world by `dt` seconds.
  Simulation code must not read wall-clock time, schedule callbacks, or poll devices.
- Input is explicit: each player receives a `Command` describing movement, turret turn,
  aim, fire, secondary-weapon, and optional charged-shot cancel intent. The input adapter
  owns key state; the simulation owns results. Player chassis come from
  `src/sim/chassis.ts`; tap/hold charge, post-launch ground lock, gesture discard, hull
  heading (`Tank.hullAngle`), and Bulwark bumper cooldown are per-tank sim state, not
  command fields.
- Collision is swept and earliest-hit: shells travel their full distance per step, bounce
  once off a wall and consume the remaining distance, and are removed on a second contact,
  an ambiguous corner, or leaving the arena. Fresh shots sweep 23 px out of the muzzle so
  they never appear beyond a nearby wall. Direct shells carry a wall-bounce budget: ordinary
  shells bounce once, Bulwark-fired shells never bounce. An alive Bulwark's passive 90°
  hull-front bumper can deflect one direct shell from any eligible party after owner grace,
  preserving ownership and spending the shell's bounce, then cools down for 3.5 s; arcs, poms,
  mines, and blasts bypass it. Rubber bumper props reflect shells at 100% without spending
  the shell's wall bounce or the world bounce count; consecutive bumper hits reset on a wall
  bounce and are capped to prevent loops, and bumpers are solid terrain for movement, line of
  sight, and aim. Mines, Lobber poms and player Mortar arcs share one `explodeBlast` path
  with a pre-blast terrain/line-of-sight snapshot; `arcLandingPoint` is the single pure
  landing calculation used by both launch and preview. Rendering only reads these results.
- Enemy kinds are deterministic: fixed sentries keep nearest-visible-player targeting,
  roamers chase within vision, bruisers search one-bounce bank paths, lobbers arc poms to
  predicted landing points, and pranksters flee and lay mines. All use bounded turning,
  telegraphs, and no ambient decisions.
- Feedback is state: spark/poof, shell-cancel, ricochet, and layered explosion effects age
  inside `stepWorld`, and the event log keeps the seven most recent entries. Rendering reads
  them; simulation owns them.
- Randomness comes only from the world's seeded numeric `rngState`, advanced by
  `nextRandom(world)` and reset with the world. No `Math.random`, clock, or injected
  closure participates in simulation state.
- The world state machine is `menu → playing ⇄ paused → cleared/defeat → completed`, plus
  `error` for invalid startup maps. `stepWorld` only advances while `playing`.
- Outcomes commit once. A same-tick defeat takes precedence over victory, and committing
  an outcome clears combat shells.
- Each player's dashed aim guide is limited to the first `AIM_LINE_SHOTS` fired shots per
  room (`Tank.aimLineShots`); a new world or restart resets it, and Mortar charge previews
  still draw. Striker and Mortar each have one usable mine slot (`player.mines` drops to 0
  when laid and recharges after the active mine is gone).
- Co-op revive is explicit sim state (`World.reviveUsed`, `Tank.reviveProgress`) with no
  command-field or adapter changes. After player movement and before enemy/projectile
  advancement, the sim accumulates a proximity hold, restores a dead tank at its wreck pose
  once per room, and applies a short `invuln` damage gate. Wrecks stay visible, non-solid,
  and non-targetable; leaving range pauses progress, and a fresh world clears all of it.
- Repeated command sequences from an identical world must produce equivalent state.
- Horde mode is a separate `World.runKind: 'campaign' | 'horde'` with `World.horde: HordeState | null` and declared border gates in `World.gates`, while `GameState` stays unchanged. A live horde run remains `playing` and advances `intermission → gate-telegraph → spawning → fighting → wave-clear → intermission`, ending only in `defeat`. The wave director in `src/sim/horde.ts` owns deterministic phases, gate choice, a bounded spawn queue, the active enemy cap, and run stats using the existing seeded RNG; spawns round-robin across at least two active gates in short bursts, wave clear requires both an empty queue and no living wave enemies, and same-step defeat wins before wave clear. Horde vehicles are solid: alive tanks push apart without collision damage, sentries step clear of gate entries, moving enemies steer around allies, and direct enemy fire waits while an ally blocks the shot line; campaign keeps non-blocking tanks. Co-op wave-end revival shares tank restoration with campaign revive but never spends `reviveUsed`; solo never revives. Intermission keeps movement/aim but blocks fire/alt/Mortar gestures until released.

## Modules

| Module                             | Responsibility                                                                                              |
| ---------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| `src/config.ts`                    | Logical arena size, fixed step, movement, combat, and timing defaults.                                      |
| `src/sim/chassis.ts`               | Player chassis tuning: Striker/Mortar/Bulwark stats, mine constants, bumper tuning, and ground-lock timing. |
| `src/sim/bulwark.ts`               | Hull-heading updates, front-arc bumper qualification, readiness, and reflection normal.                     |
| `src/sim/types.ts`                 | Shared plain-data types for factions, commands, tanks, shells, mines, poms, world.                          |
| `src/sim/maps.ts`                  | Authored map grids, validation, cork-solid enemy reachability, spawn and enemy-kind placement rules.        |
| `src/sim/rng.ts`                   | Deterministic mulberry32 world RNG advanced in place.                                                       |
| `src/sim/kinds.ts`                 | Declarative enemy-kind tuning and mine constants.                                                           |
| `src/sim/nav.ts`                   | Structural tile-center pathing, patrols, and flee paths.                                                    |
| `src/sim/ballistics.ts`            | Bruiser bank solutions plus pure Mortar arc range and landing-point helpers.                                |
| `src/sim/collision.ts`             | Ray/AABB and ray/circle tests, earliest wall, reflection, tank movement, line of sight.                     |
| `src/sim/combat.ts`                | Firing, muzzle sweep, shared blast/damage, shells, mines, bounded advancement.                              |
| `src/sim/enemies.ts`               | Per-kind enemy brains: sentry, roamer, bruiser, lobber, and prankster.                                      |
| `src/sim/horde.ts`                 | Horde phases, wave composition/cadence, gate selection, spawn queue/cap, and run stats.                     |
| `src/sim/poms.ts`                  | Lobber pom and player Mortar arc flight, landing, blast, and cork damage.                                   |
| `src/sim/feedback.ts`              | Bounded event log plus spark/poof, shell-cancel, and layered explosion effects.                             |
| `src/sim/world.ts`                 | Entity creation, room loading, shared-revive hold/completion, outcome commits, fixed-step orchestration.    |
| `src/render/renderer.ts`           | DPR-aware Canvas rendering, aim/first-bounce guide, effects; read-only canvas surface.                      |
| `src/input/keyboard.ts`            | Key sets, held-key state, focus/overlay guards, command sampling.                                           |
| `src/input/gamepad.ts`             | Pad assignment, deadzones, stick/keyboard precedence, fire, Start, menu navigation.                         |
| `src/input/touch.ts`               | Touch move/aim gestures, tap-to-fire, configurable hold-fire, and edge-triggered secondary-button state.    |
| `src/input/mobile.ts`              | Compact touch layout, secondary button, fullscreen, dismissible portrait hint, and touch hold-fire options. |
| `src/presentation/level-select.ts` | Pure level-select row and preview markup, and blueprint-preview SVG generation.                             |
| `src/presentation/level-list.ts`   | Pure window math for the fixed-height, no-scroll room list.                                                 |
| `src/presentation/hud-model.ts`    | Pure HUD state for chassis-specific shell/mine/cooldown and dead/revive readouts.                           |
| `src/presentation/horde-hud.ts`    | Pure horde HUD/banner models, wave composition icons, and defeat summary formatting.                        |
| `src/presentation/tanks-select.ts` | Pure Tanks-screen markup and chassis selection.                                                             |
| `src/test-bridge.ts`               | Test-build-only scenarios, bounded manual ticks, copied snapshots, events, rendering.                       |
| `src/main.ts`                      | Menus, overlays, HUD, pause/retry, RAF loop, fixed-step accumulator, input composition.                     |

## Guardrails

Guardrails are requirements, not suggestions:

- Strict TypeScript across focused projects (`app`, `sim`, `tooling`, `unit`, `e2e`,
  `fixtures`), with `noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`, and no
  unused code.
- The sim project has `lib: ["ES2023"]` and `types: []`, so DOM and Node types are absent.
- ESLint's type-checked strict config bans `any`, unsafe operations, non-null assertions,
  inline config, and unhandled union variants.
- Sim-specific ESLint rules ban browser/Node globals, adapter/UI imports, and ambient
  `Math.random`/`Date.now`/`performance.now`.
- `tests/architecture/guardrails.test.ts` lints positive and negative fixtures with
  `ignore: false` and asserts exact rule IDs. Negative fixtures are excluded from normal
  linting so they cannot poison the maintained tree.
- The unit test project includes `DOM` types only so `tests/unit/renderer.test.ts` can
  supply a structural fake canvas and prove rendering is read-only. The simulation project
  remains DOM-free.
- Release builds do not install deterministic test hooks. `__TEST_BUILD__` is a
  compile-time constant replaced by Vite; only the `test` mode installs the bridge. Both
  production release suites assert `window.__TOYBOX_TEST__` is absent even with `?test=1`.

## Test boundary

`src/test-bridge.ts` is an application-layer module: it composes simulation helpers,
scenarios, and a narrow host interface supplied by `src/main.ts`. It does not leak the
mutable world, accepts only validated scenario names/options and bounded tick counts, and
returns copied snapshots. Taking the clock disables RAF simulation while leaving rendering
and HUD updates active, so there is exactly one simulation time owner. Scenario changes
reuse the same input/reset discipline as normal room loads.

## Scope

Gates C and D complete the behavior-preserving migration. Simulation parity covers config,
maps/validation, collision, combat, enemy-kind AI, feedback state, and the fixed-step loop.
Gate D adds keyboard/gamepad adapters, rendering parity (aim/bounce guide and effect
visuals), UI/runtime composition, the typed test-only bridge, manual-tick automation, and
release proof that the bridge is absent. Gate E owns hardening, delivery, cross-browser CI
evidence, and visual-baseline approval. Do not add speculative architecture while
implementing it.
