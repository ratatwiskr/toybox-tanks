# 03 — Mortar sim

**Goal:** implement Mortar weapon rules in the sim, fully testable without UI. Striker unchanged.

## Depends on

Slice 01 (chassis plumbing, stable ids) and slice 02 (`explodeBlast` supports LOS/chaining/cork chip options).

## Scope

### Sim types/state

- `Tank`: ensure `fireHeld` (seconds or null), `firePrev` (boolean) exist (neutral defaults from slice 01). `cooldown` is shared weapon cooldown for Mortar.
- `SimulationEvent`: add `arc` (`launched|landed`) union members; update exhaustive switches (`audio/events.ts` returns null).
- Poms/arcs: either extend `Pom` with a source/visual marker or add a distinct arc entity; prefer minimal extension that preserves existing Lobber pom behavior and renderer. Must record shooter/faction for color and not be cancellable by shells.

### Rules (D8-D11)

- Gesture (fire boolean only):
  - `firePrev` starts `true` on create/reset (held-through-start cannot fire).
  - Press edge when fire true, firePrev false, cooldown==0, alive: `fireHeld = 0`.
  - Ignored press while cooldown>0 or dead: no gesture; holding through cooldown end does not start.
  - While held: `fireHeld += dt`.
  - Release with `fireHeld < 0.25`: fire direct round (tap).
  - Release with `fireHeld >= 0.25`: launch arc (lob).
  - `fireHeld >= 1.25`: clamp range at max; no auto-fire.
- Tap direct round: shell entity, one bounce, cancels with other direct shells, normal owner grace/team/enemy rules, can trigger armed mines, chips cork, uses muzzle sweep (23px). Speed 150, cooldown 1.0. Emits `shot`.
- Arc:
  - Launch at tank center, landing = center + range*turret dir at release. Range = `min(360, 100 + (fireHeld-0.25)*260)`.
  - Clamp to arena interior (24px inset like pom). If landing in wall/live-cork cell, pull back along aim line toward tank to last passable point; minimum tank position.
  - Fixed flight 1.0s. Flies over walls/corks/tanks/shells; not a shell; not cancelled. Continues if shooter dies.
  - On landing: `explodeBlast` with radius 46, LOS pre-blast snapshot, hurts all (no grace), chips cork 1 hit, chains live mines in radius (LOS) with 0.12s. Emits `arc` landed; `shot` on launch.
- Shared cooldown: tap 1.0, lob 1.8. No buffering.
- `discardGestures(world)`: clears `fireHeld=null`, `firePrev=true` for all players. Call on player damage? spec: "Death ... discard the gesture without firing" (damage() for player should clear). Also app calls on pause/reset/clear.

### Integration points

- `stepWorld`: update gesture state before/around shooting; for Mortar, do not use Striker mag/ammo path. Keep Striker logic unchanged.
- `createTank`/reset: `fireHeld=null`, `firePrev=true`.
- `damage()`: clear gesture for damaged player.
- `commitOutcome`/world reset: clear arcs/poms/mines/shells as before; gestures reset by create/reset.

## Tests (TDD first)

`tests/unit/mortar.test.ts`: tap fires on release (not press), 0.25s boundary is lob, range curve/clamp, pullback from wall/cork, flight fixed 1.0s, no shell cancel, lands after shooter death, blast hurts/LOS/chips/chains mines, cooldowns and no-buffer/no-hold-through-cooldown, firePrev initial true, discard on pause/reset/death path, deterministic hash same inputs, 0.1s catch-up == 12 fixed steps.

Also update `audio-events.test.ts`, `poms.test.ts` (ids), world/reset tests for new fields.

## Risks

- Off-by-one tick on press/release detection. Define clearly: release is observed when `fire` false and `fireHeld != null`.
- Landing pullback needs cell/passability check consistent with map grid/cork occupancy; reuse existing nav/passability helpers, but remember corks are destroyed dynamically.
- Arc entity vs Pom: avoid breaking existing Lobber (`spawnPom`/`updatePoms`) while sharing blast.

## Session workflow

- Continue on the PR 4 feature branch. Commit locally with `Refs #83`.
- Tick checklist before ending session; record verification evidence.

## Checklist

- [ ] Gesture state (`fireHeld`/`firePrev`) + discard/reset/damage rules
- [ ] Tap direct round (150, cooldown 1.0, muzzle sweep, normal shell rules)
- [ ] Arc launch/landing pullback/flight/blast/chain/cork chip (D8-D11)
- [ ] `arc` sim event + exhaustive handlers
- [ ] Mortar unit tests (timing/range/determinism/catch-up/reset)
- [ ] `npm run verify:fast` recorded

## Done when

- Mortar sim passes all new tests.
- Striker replay/golden tests unchanged.
- `npm run verify:fast` green.
