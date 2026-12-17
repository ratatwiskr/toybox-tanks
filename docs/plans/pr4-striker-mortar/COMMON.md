# COMMON — PR 4 Striker & Mortar

This file is the shared context for every implementation session. Read it before touching code.

## Goal / acceptance

- Prove: a partner changes which shots are safe (teammate can trigger your mine), which lanes can be crossed (mortar arc over walls), and whether a mistake can be recovered (retry still < 1s / shared retry unchanged).
- Keep solo and duplicate pairs viable; no mandatory pairing. No room rebalance in this PR.
- Preserve PR 3 default feel for **Striker + Striker with no mines** (golden replay gate).

## Non-negotiables (from AGENTS + issue)

- Small coherent diff; one slice per PR/commit series as planned here. Use `Refs #83` only.
- Do not guess player-visible rules not in spec/issue; stop and comment.
- Sim stays DOM/Node-free, deterministic given same inputs/build/runtime; no real-time reads. Rendering reads state only.
- Keep one combat/progression implementation in sim/app code, not UI/tests.
- No `any`/weakening tests/disabled checks/silent config edits. TDD for behavior changes: failing test first (lowest layer), then fix.
- Never claim unrun checks passed. Record tested SHA, commands, exits, artifacts, NOT RUN.
- `reference/*.html` immutable. No new deps/installs.

## Baseline (main @ b8c34ea)

- 120 Hz fixed step (`config.fixedStep 1/120`, `maxSteps 16`). **Do not add a tick-rate option.**
- PR 3 ruleset: 1 HP, friendly fire on, 2-shell mag, 0.35s gap, 1.1s recharge, owner grace 0.15s, one bank, defeat wins same-step final trade.
- Command: `{x,y,turn,fire,aim?,alt?}` — no press/release/hold duration.
- Player mine exists: G/`/`/pad X/touch Mine button, 1 active, press-again detonates, 1.2s recharge after blast, arms 0.4s, placed 20px behind turret, opposite-faction proximity, opposite-faction shell instant, chain 0.12s no LOS. Blast r52 (+0.4*tank r), LOS blocked by walls/live corks, hurts all living tanks incl owner/teammate, no owner grace, chips cork in 0.8*blast.
- Enemy pom (Lobber): 1.1s flight, r46, 60% lead, wall-occluded blast, not cancellable, no mine-chain interaction today.
- HUD: hearts + shell pips + room pill. Menus: `modes|levels|options|confirm`. Touch: P1 only, tap/hold-fire by stick magnitude, Mine button.

## Decision defaults (implement unless owner overrides)

| ID  | Default                                                                                                                                                                                                                                                                                                                                |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Default loadout `['striker','striker']` (solo uses `[0]`).                                                                                                                                                                                                                                                                             |
| D2  | Mine stock 2 per tank per room, active 2, no refill, no refund, 0.5s lay gap. **Owner override (2026-12-16, playtested):** unlimited uses, one active mine at a time, no stock limit.                                                                                                                                                  |
| D3  | Remote detonation removed; Mine button lays only. **Owner override (2026-12-16, playtested):** remote detonation restored (second press detonates active mine).                                                                                                                                                                        |
| D4  | Any shell triggers any _armed_ mine (owner/teammate/enemy). Unarmed mines inert to shells.                                                                                                                                                                                                                                             |
| D5  | Proximity/fuse expiry -> 0.35s warning (non-cancellable). Shell hit = instant. Chain = 0.12s. Prankster mines keep instant proximity/no fuse for now.                                                                                                                                                                                  |
| D6  | Player mine fuse 9.0s after lay, then warning (total 9.35s). **Owner override (2026-12-16, playtested):** 20s self-destruct fuse (explosion).                                                                                                                                                                                          |
| D7  | Blast LOS uses pre-blast terrain snapshot (walls + live corks). Cork destroyed by this blast still blocks this blast; later blasts see it gone. Chain scheduling uses same LOS test. Cork chip keeps distance-to-rect rule.                                                                                                            |
| D8  | Mortar: speed 85; arc tapMax 0.25s, minRange 100, maxRange 360, rangeRate 260px/s, flight 1.0s, blast = `MINE.blast` (72), lobCooldown 1.8s, post-shot ground lock 1.25s. Slice 03 direct-shell stats (150 px/s, 1.0 s cooldown) are superseded by D17, not active defaults.                                                           |
| D9  | Mortar fires on release; no auto-fire at max charge; no in-game cancel; pause/retry/death discard gesture.                                                                                                                                                                                                                             |
| D10 | Arc landing pulled back along aim line to last passable point before wall/cork; marker shows pulled-back point; shared pure `arcLandingPoint` helper (04b).                                                                                                                                                                            |
| D11 | Arc blast chips cork 1 hit (distance <= blast), triggers live mines in radius (LOS) with 0.12s chain, hurts all. **Owner override (2026-12-17):** player arcs match mines (close cork destroyed, edge chipped, chain radius = blast); enemy lobber poms keep r46 chip.                                                                 |
| D12 | New Tanks screen (from level select / cleared / defeat / completed), not Pause. In-memory loadout only.                                                                                                                                                                                                                                |
| D13 | `?tanks=striker,mortar` boot param (invalid ignored) + bridge scenario option.                                                                                                                                                                                                                                                         |
| D14 | New Mortar hull/turret SVGs (p1/p2), procedural fallback.                                                                                                                                                                                                                                                                              |
| D15 | Retry unchanged; same room + same loadout, full reset.                                                                                                                                                                                                                                                                                 |
| D16 | Mortar may not aim or fire while driving (zero movement input); starting to drive discards an active charge and needs a fresh press (2026-12-17 owner).                                                                                                                                                                                |
| D17 | Mortar has no Striker-style shell; every press/release lobs, tap = `minRange`, all arcs use `lobCooldown` (2026-12-17 owner).                                                                                                                                                                                                          |
| D18 | Slice 05 visuals: reuse `pom-marker` at `arcLandingPoint` for pre-launch preview (from press, min range on tap) and incoming shots; overlay P1 blue / P2 orange ring + crosshair, Lobber stays red. Keep bomb/pom sprite with ground shadow + zoom cue; no new tinted assets, rocket/artillery art or audio in PR4 (2026-12-17 owner). |
| D19 | 1.25 s post-shot ground lock after every Mortar launch (tap or hold) and every Lobber lob; starts at launch, reuses `Tank.groundLock`, blocks move/turn/aim/fire (2026-12-17 owner).                                                                                                                                                   |
| D20 | Mortar `alt` (G / backtick / pad X) disabled, consistent with hidden touch mine button and HUD pips (2026-12-17 owner).                                                                                                                                                                                                                |

Numbers marked **[hypothesis]** in spec are isolated table values, not hard-coded magic.

## Open decisions / overrides

These were discussed and accepted as plan defaults. Implement them unless the owner overrides on #83. Record any override in the PR description and in this file.

**2026-12-16 owner override (playtested):** D2/D3/D6 mine defaults changed as noted in the table above (one active mine, remote detonate, 20s fuse, unlimited uses). Mine blast radius increased and close-vs-edge cork damage added.

**2026-12-17 owner override (playtested):** D8/D11 Mortar rules changed as noted above (min-range tap lob, mine-level blast parity, no direct shell); D16–D20 added (stand-still, mortar-only, visuals, 1.25 s ground lock, `alt` disabled). Partition and reasoning: [`PLAYTEST-FOLLOWUPS.md`](./PLAYTEST-FOLLOWUPS.md). Implement in [`04b`](./04b-mortar-gameplay.md) (sim) and [`05`](./05-rendering-art-catalogue-docs.md) (visuals); do not pull into slice 04.

1. **D1 default loadout:** `['striker','striker']` (solo `[0]`). Keep for clean A/B vs `main`. Co-op can pick Mortar from Tanks screen.
2. **D2/D3/D6/D8 values:** accept spec defaults as isolated table values in `src/sim/chassis.ts` (and mine constants where shared). No scattered literals; owner override is a one-line value change.
3. **D3 detonate removed:** Mine button lays only. No press-again detonate path.
4. **D4 any armed mine is shootable by any shell** (owner/teammate/enemy). Unarmed mines inert to shells/proximity but can be chain-scheduled.
5. **Mortar release latency:** accept D9 (tap up to 0.25s resolves on release). A 1-tick tap pulse is well under 0.25s. Hardware feel remains NOT RUN.
6. **Copy cleanup split:** change Prank Alley hint in slice 02 (required by D3) and Mine aria-label. Defer Corner Shark "5 hits to kill" and "Confetti Cannons" rename unless owner asks now (stale, not mechanics-blocking).
7. **D16 stand-still:** "driving" means nonzero movement **command** (deterministic), not measured velocity. Starting to drive during a charge discards it; a later stop does not resume it.
8. **D17/D18 range cue:** touch range still follows hold duration; stick magnitude only gates `fire`. If the owner wants drag distance to set range, that is a future concept (`FUTURE-IDEAS.md`), not 04b/05.
9. **D19 ground lock mechanics:** add `Tank.groundLock` for the post-launch floor lock; move its decrement to the shared per-tank tick so enemy lobs do not decay twice. The room 9 Lobber fires during the golden replay, so the owner approved re-baselining that one room on 2026-12-17; rooms 1/5/19 are unchanged. Record the replay change as deliberate Lobber behavior, not as preserved PR 3 behavior.
10. **D20 alt key:** confirmed disabled for Mortar; no keyboard/pad exception to the hidden touch mine button.

If an unresolved player-visible rule appears during implementation, stop and comment (do not guess).

## Architecture / refactor guidance (do before building on top)

- **Single source for chassis stats**: add `src/sim/chassis.ts` (plain data). Sim reads player movement/fire/mine/mortar values from chassis; enemies stay on `KINDS`. Keep `CONFIG` legacy player fields for compatibility/tests.
- **Single blast path**: `explodeBlast(world, source)` shared by mine, pom, arc. One place for terrain snapshot, damage walk, cork chip, mine-chain scheduling. Do not duplicate in `combat.ts`/`poms.ts`.
- **No object refs in world entities**: mine stores `ownerId` (not `Tank` ref). Poms get stable incrementing ids (`world.nextPom`), not `poms.length+1`.
- **Input stays generic**: keep `Command` unchanged. Gesture/tap-hold is per-tank sim state (`fireHeld`, `firePrev`) so keyboard/pad/touch all feed the same `fire` boolean. Do not add device-specific command semantics.
- **Extract pure models from DOM**: `presentation/hud-model.ts`, `presentation/tanks-select.ts` (like `level-select.ts`) for unit tests without DOM.
- **Reset discipline**: any new world/tank field must be initialized in create/reset and covered by world reset tests. Add `discardGestures(world)` for pause/clear paths; `createTank` sets safe defaults (`firePrev=true`, `fireHeld=null`, `groundLock=0`).

## Hazard map (confirmed in code)

| Hazard                                                   | Where                                                    | Plan                                                                                                                                                                                   |
| -------------------------------------------------------- | -------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| No fire press/release in Command                         | `sim/types.ts`, `input/*`                                | Sim gesture state, not command fields.                                                                                                                                                 |
| Mine trigger ignores friendly shell                      | `combat.ts` `advanceShell`/`resolveShellCollisions`      | D4: allow any armed mine hit by any shell; keep unarmed inert.                                                                                                                         |
| Mine owner object ref                                    | `types.ts`/`combat.ts`/`enemies.ts`/`renderer.ts`/bridge | `ownerId:string` + lookup.                                                                                                                                                             |
| Mine blast radius/cork chip (owner adjustment)           | `combat.ts`/`kinds.ts`/tests                             | Blast radius 72; close cork destroyed, edge cork chipped (mines only).                                                                                                                 |
| Pom id not stable after removal                          | `poms.ts`                                                | `world.nextPom`.                                                                                                                                                                       |
| Player stats from global CONFIG                          | `world.ts`, `combat.ts`, `main.ts`, `body-heading.ts`    | chassis table; `MIN_BODY_TURN_DISTANCE` uses fastest chassis.                                                                                                                          |
| Chain ignores LOS; tank blast respects LOS               | `combat.ts`/`poms.ts`                                    | unify with pre-blast snapshot LOS (D7).                                                                                                                                                |
| Exhaustive sim event switch                              | `audio/events.ts` (+ any other switch)                   | add `mine`/`arc` events -> `null` sound for now.                                                                                                                                       |
| Touch hold-fire auto-repeat conflicts with Mortar charge | `input/touch.ts`/`input/mobile.ts`                       | chassis-aware mapping: Mortar uses hold as charge gesture (no auto-repeat pulse); tap direct shell was slice 03 behavior, superseded in 04b by min-range lob (D17). Striker unchanged. |
| Pause/blur/hidden-tab looks like release                 | `main.ts` clear/pause paths                              | call `discardGestures` when playing/paused and on reset/init.                                                                                                                          |
| Mine button aria says detonate                           | `input/mobile.ts`                                        | change to "Lay mine" (D3).                                                                                                                                                             |
| Prank Alley hint stale                                   | `sim/maps.ts`                                            | change in mine-rework slice.                                                                                                                                                           |
| `groundLock` decayed only for enemies                    | `world.ts` `stepWorld`, `enemies.ts` `updateEnemy`       | D19: shared decrement; player command block skipped while locked to the ground; no double decay.                                                                                       |
| Marker SVG fixed red                                     | `src/assets/svg/pom-marker.svg`, `renderer.ts`           | D18: keep sprite, overlay player-color ring/crosshair; no new tinted assets.                                                                                                           |

## File map

Sim: `src/sim/chassis.ts` (new), `types.ts`, `world.ts`, `combat.ts`, `poms.ts`, `enemies.ts`, `maps.ts` (hint only), `kinds.ts` (unchanged values except no mine semantics moved).  
Input: `src/input/keyboard.ts` (unchanged mapping), `src/input/gamepad.ts`, `src/input/touch.ts`, `src/input/mobile.ts`, `src/main.ts`.  
UI/render: `src/index.html`, `src/main.ts`, `src/styles.css`, `src/mobile.css`, `src/render/renderer.ts`, `src/presentation/body-heading.ts`, `src/presentation/level-select.ts`, `src/presentation/hud-model.ts` (new), `src/presentation/tanks-select.ts` (new).  
Assets/audio/bridge: `src/assets/*`, `src/audio/events.ts`, `src/test-bridge.ts`, `tests/visual/catalogue-support.ts`.  
Docs: `docs/progress.md` (only if needed for real status evidence), `docs/architecture.md`/`verification.md`/ADR 0007 as rules change, `README.md` controls.

## Verification (run/record per slice as applicable)

Per-slice minimum: `npm run verify:fast` (+ focused tests).  
Before merge / full slice set: `npm run maps:check`, `npm run test:coverage`, `npm run test:e2e`, `npm run test:visual` (capture only, no approval), `npm run test:release`, `npm run build:single` + `file://` smoke, `npm run build:context`.

Hardware/real-device NOT RUN unless actually done: two physical pads, phone touch feel, shared-keyboard rollover, real Safari/iOS, FX overlap legibility. Automated WebKit/synthetic gamepads do not count.

## Evidence rule

Record tested SHA, exact commands, exit codes, artifact paths, and NOT RUN items. For visual changes include scene IDs and state "catalogue updated, not approved baseline". No aesthetic approval by an agent that cannot inspect images.
