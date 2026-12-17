# 04b — Mortar gameplay follow-ups (sim only)

**Goal:** apply the owner's 2026-12-17 playtest rules that change gameplay, without
touching Striker+Striker golden-replay behavior or pulling scope into slice 04/05.

**Current state:** slices 01–03 are committed; slice 04 is committed locally as `2a89e37`.
Insert 04b after 04 and **land it before 05**: the renderer's floor preview must use the
same pure landing helper and final blast value defined here.

**Next decision:** none. The owner confirmed D5 (`alt` disabled) and set the post-shot
ground lock to 1.25 s in D6. Stop and ask on #83 only if a new ambiguity appears.

## Depends on

- Slices 01–04 complete and `npm run verify:fast` green.
- Owner decisions in [`PLAYTEST-FOLLOWUPS.md`](./PLAYTEST-FOLLOWUPS.md).

## Decisions

| ID  | Decision                                                                                                                                                                                                                            | Reasoning                                                                                                                                                                                         |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| D1  | Mortar may not aim or fire while driving. Gate turret rotation **and** the charge gesture on zero movement input; starting to drive during a charge discards it (no lob, no cooldown) and requires a fresh press.                   | Owner wants to even out the weapon's advantage. Using command input (not velocity) keeps the sim deterministic; "aim or fire" covers both paths.                                                  |
| D2  | Mortar has no direct shell. Every press/release lobs; a short tap lobs at `minRange`, holding extends range. All arcs use `MORTAR_WEAPON.lobCooldown`.                                                                              | Owner locked "minimum-range lob" and "solely use its mortar". Supersedes the slice 03 tap-direct-shell decision.                                                                                  |
| D3  | Player Mortar arcs get mine-level blast: radius = `MINE.blast` (72), cork close-destroy / edge-chip, chain radius = blast. Enemy lobber poms keep r46 chip behavior.                                                                | "Damage of mortar rounds identical to mines" while preserving the Striker golden replay and enemy balance.                                                                                        |
| D4  | Extract pure `arcRange(hold)` and `arcLandingPoint(world, tank, hold)` into `src/sim/ballistics.ts`; `launchArc` and the slice 05 preview both call them.                                                                           | One combat implementation; no duplicated landing math in the renderer.                                                                                                                            |
| D5  | **Confirmed:** disable `alt` for Mortar. Arc launches keep the existing muzzle poof; the 23 px direct-shell muzzle sweep goes away with the shell.                                                                                  | Touch hides the mine button and the HUD hides mine pips, so keyboard/pad `alt` is the last inconsistency with "solely use its mortar".                                                            |
| D6  | **1.25 s post-shot ground lock** after every Mortar launch (tap or hold) and every Lobber lob. Reuse `Tank.groundLock`; while locked to the ground the shooter ignores move/turn/aim/fire commands. Starts on launch, not on press. | Owner wants blind tap shots to carry a cost and applied the same rule to Lobbers. 1.25 s is shorter than Mortar `lobCooldown` (1.8 s) and Lobber cooldown, so it changes mobility, not fire rate. |

## Scope

### `src/sim/world.ts`

- Move the `groundLock` decrement into the shared per-tank tick at the top of `stepWorld` (both
  factions); remove the duplicate decrement in `updateEnemy` so enemies do not decay twice.
  For players, skip the whole command block while `groundLock > 0`: zero `vx`/`vy`, keep
  `fireHeld = null`, and set `firePrev = command.fire` so a button held through the ground lock
  cannot start a fresh charge when it ends.
- In the player command loop, after movement input is normalized: when `chassis.id ===
'mortar'` and `Math.hypot(mx, my) > 0`, skip turret `aim`/`turn` and skip
  `updateMortarGesture`; if `player.fireHeld !== null`, clear it (`fireHeld = null`,
  `firePrev = true`). A later stop does not resume the old charge.
- Gate `alt` for Mortar (D5 confirmed): never call `altWeapon` for that chassis.
- Keep `discardGestures(world)` for pause/blur/hidden-tab; add a single-tank variant if
  needed so the driving discard shares the same state transition. Ground lock persists through
  pause because sim time does not advance; retry/death reset via `createTank`, which already
  initializes `groundLock` to 0.

### `src/sim/combat.ts`

- Delete `fireMortarTap` and its import in `world.ts`.
- On gesture release, call `launchArc(world, player, Math.max(held, MORTAR_WEAPON.tapMax),
events)` for both taps and holds. `launchArc` already clamps hold to `minRange` at
  `tapMax`; no second gesture path. Remove the separate `fireMortarTap` release branch.
- In `launchArc`, set `tank.groundLock = MORTAR_WEAPON.groundLock` (1.25 s) after a successful
  launch; this is the only ground lock source for players. Keep it next to `cooldown` assignment
  so tap and hold share one transition.
- Extend `BlastSource.source` to `'mine' | 'pom' | 'arc'`. Apply the hard cork rule
  (close destroy / edge chip) and `corkRadius = blast * 0.8` to `mine` **and** `arc`; keep
  owner `mineCooldown` only for `mine`; keep `'pom'` as the enemy lobber chip path.
- `fireDirectShell` stays: `shoot` still uses it for Strikers and enemies.

### `src/sim/chassis.ts`

- Remove now-unused `tapCooldown` and `directShellSpeed` from `MORTAR_WEAPON` after checking
  references (tests included); D8/D17 supersede the slice 03 direct-shell stats.
- Set `MORTAR_WEAPON.blast` from a shared constant (`MINE.blast`) to avoid drift.
- Add `groundLock: 1.25` (owner-set value). The existing gesture clamp `Math.min(1.25, ...)`
  in `updateMortarGesture` should reuse this constant so hold cap and ground lock do not drift.

### `src/sim/poms.ts`

- `explode` passes `source: pom.kind === 'arc' ? 'arc' : 'pom'`, arc `corkRadius = blast *
0.8`, arc `chainRadius = blast`; enemy poms unchanged.
- `spawnPom` sets `enemy.groundLock = GROUND_LOCK_TIME` (1.25 s) at launch. Define the shared
  constant once in `src/sim/kinds.ts` and reuse it as `MORTAR_WEAPON.groundLock` so player
  and Lobber ground lock cannot drift; no duplicate magic number.

### `src/sim/ballistics.ts`

- Add `arcRange(hold)` and `arcLandingPoint(world, tank, hold): Point` (clamp + passability
  pullback moved out of `launchArc`). Pure: no mutation, no events, no clock reads.

## Tests (TDD, lowest realistic layer first)

- Rewrite `tests/unit/mortar.test.ts`: tap yields one pom at `minRange`, zero shells and
  `lobCooldown`; replace tap-direct-shell damage/mine-trigger cases with arc equivalents;
  add driving cases (no turret turn, no charge start, discard on drive start, fresh press
  needed after stopping); add `alt` disabled for Mortar (D5 confirmed).
- Ground-lock cases at sim layer: after tap and after hold, player position/angle stay fixed for
  1.25 s under full movement/aim/fire commands; commands resume afterwards; held fire
  through the ground lock does not start a new charge. Lobber `groundLock` is 1.25 s after `spawnPom`
  and decays exactly once per fixed step. Reset/retry restores `groundLock = 0`.
- Extend `tests/unit/mines.test.ts` or add `tests/unit/blast-parity.test.ts`: arc matches
  mine radius/cork/chain/LOS; enemy pom keeps r46 chip.
- Cover `arcLandingPoint` (including a destroyed cork immediately changing the landing
  point) and confirm it matches the actual landed pom for the same hold.
- Golden replay check: the fixture's final snapshot had no poms, but room 9's Lobber does lob
  during the 20s script. Adding its ground lock changes that room's outcome and enemy timing.
  Owner approved re-baselining on 2026-12-17; rooms 1/5/19 remain byte-for-byte unchanged and
  only room 9 was updated. Record this as a deliberate Lobber behavior change in the PR
  description; do not present the replay as still matching PR 3.
- e2e touch (`tests/e2e/mobile.spec.ts`): tap produces a pom, not a shell. Existing
  blur/charge-discard coverage in `tests/e2e/input-ownership.spec.ts` stays green.

## Docs

- Update [`COMMON.md`](./COMMON.md) D8/D11/D16–D20 and the override note; mark the slice 03
  tap-direct-shell decision superseded.
- Confirm the PR description records these as deliberate behavior changes: stand-still,
  mortar-only lob, ground lock for players and Lobbers, mine-level player blast, `alt` disabled.

## Checklist

- [x] Owner decisions locked: D5 `alt` disabled, D6 ground lock 1.25 s (see `PLAYTEST-FOLLOWUPS.md`)
- [x] Stand-still aim/fire + charge discard tested at sim layer
- [x] Mortar-only lob (tap = min range) + unused weapon fields removed
- [x] 1.25 s ground lock after every player lob and Lobber lob; `groundLock` decay once; reset clean
- [x] `alt` disabled for Mortar on keyboard/pad/touch (sim gate; UI already hidden for touch/HUD)
- [x] Mine-level blast parity for player arcs; enemy pom unchanged
- [x] `arcRange` / `arcLandingPoint` shared with slice 05 preview
- [x] Focused tests + `npm run verify:fast` recorded with SHA/commands/exits: at
      `378057d`, focused sim/visual suites passed and `npm run verify:fast` exit 0
      (56 files / 511 tests); full `CI=1 npm run verify` exit 0. See `docs/progress.md`.

## Done when

- Driving in a Mortar disables aiming/firing; a tap and a hold both lob and ground lock the
  shooter for 1.25 s; Lobbers ground lock the same way; Mortar blast matches mines; the golden
  replay is re-baselined only for room 9's lobbed Lobber (rooms 1/5/19 unchanged);
  `verify:fast` is green.

## Out of scope

- Floor preview, shadow/zoom VFX, SVG art, catalogue: slice 05.
- Audio and any new input scheme: [`FUTURE-IDEAS.md`](./FUTURE-IDEAS.md).
