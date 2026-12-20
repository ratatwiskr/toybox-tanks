# 02 — Loadout, input, HUD and test bridge

**Goal:** make Bulwark selectable and playable through every normal path, with
minimal UI/HUD updates and deterministic test-bridge coverage. Do not change
sim bumper rules in this slice.

## Depends on

Slice 01 (Bulwark chassis/bumper sim exists and tests are green).

## Work

1. **Loadout plumbing**
   - Update `parseLoadout`/`isChassisId` use anywhere two chassis were
     hardcoded. Confirm `?tanks=bulwark,bulwark` (and mixed/solo) boots and
     reuses existing loadout reset discipline.
   - `src/main.ts`: extend the `tank-pick` click allowlist from
     striker/mortar to include `bulwark`; update Tanks-screen keyboard/pad
     navigation (`colOf` currently treats only Mortar as column 1 and clamps
     right to 1) to support three columns (Striker, Mortar, Bulwark) via a
     shared order rather than scattered magic numbers.
   - `src/test-bridge.ts`: replace the hardcoded striker/mortar `resolveLoadout`
     conversion with `isChassisId`; keep string `?chassis` parsing consistent.
     Keep `tanks` scenario default stable (`['striker', 'mortar']`) unless tests
     need explicit Bulwark options; do not break existing bridge assertions.

2. **Tanks screen**
   - Add a Bulwark card in `src/presentation/tanks-select.ts` with clear copy
     that teaches hull facing and the tradeoff (for example: "Drive to face
     shots. Front bumper deflects one shell, then recharges. Your shots do not
     bounce. No mines.") and a shield/bumper silhouette consistent with existing
     simple SVG cards.
   - Update `chassisName`, labels/chips (`Tanks: Striker · Bulwark`), and solo
     label behavior. Duplicate/mixed selections must render selected states.
   - Update `src/styles.css` tank-card grid so three cards fit on desktop and
     compact layouts without overlap or clipped labels; check relevant e2e
     menu-layout and mobile layout expectations.
   - Ensure Bulwark can be selected for P1 and P2, and solo uses the P1 choice.

3. **Input behavior**
   - Bulwark fire is press-to-shoot like Striker (keyboard/gamepad/touch), with
     the user's normal touch hold-fire option; it must not force Mortar's
     hold-fire gesture.
   - With the no-mine Bulwark, `alt` is ignored, the touch Mine button is
     hidden, and existing `mobile.setPlayerChassis`/`syncAltMode`/hold-fire sync
     handle Bulwark correctly. Mortar keeps its hidden button/forced hold mode;
     Striker keeps its mine button. Bulwark fire is press-to-shoot like Striker;
     its shells are direct rounds that do not bounce off walls, with no special
     deflecting weapon and no wall bounce.
   - No new `Command` fields or input adapter state. Clear/pause/focus-loss paths
     stay unchanged; verify `discardGestures` and input reset tests still pass.

4. **HUD**
   - Extend `src/presentation/hud-model.ts`: add a Bulwark branch with the
     2-shell magazine (same semantics as Striker), hidden/empty mine pips, and
     bumper ready/cooldown status (`bumper` field or equivalent) derived from
     `Tank.bumperCooldown`. Show that the bumper follows the hull, not the
     turret (for example "shield ready" or "shield 2.1s").
   - Add a `CHASSIS_SHORT` label for Bulwark and extend `hudAimText` with bumper
     status (`bumper ready` or remaining seconds) while keeping Striker/Mortar
     output unchanged.
   - Update `src/main.ts` HUD wiring minimally if a new model field is rendered;
     no layout rewrite. Keep dead/revive HUD behavior truthful.

5. **Test bridge and snapshots**
   - Add `bumperCooldown` and `hullAngle` to `TankSnapshot`/`snapshotTank` in
     `src/test-bridge.ts`.
   - Add deterministic scenarios (names final in implementation, suggested
     `bulwark-deflect` and `bulwark-cooldown`) using the real sim/chassis state
     and copied snapshots:
     - `bulwark-deflect`: Bulwark with hull facing an incoming direct shell so
       the shield arc/deflection feedback is visible and state shows
       cooldown/bounce;
     - `bulwark-cooldown`: Bulwark mid-cooldown so the inactive/dim arc and
       timer ring can be reviewed;
     - optionally a side/back-hit or mixed-loadout fixture only if it covers a
       distinct readable state.
   - Do not leak mutable world state. Keep bridge code out of production
     builds.

6. **Tests**
   - Update/add unit tests: `loadout.test.ts` (Bulwark parsing, single slot),
     `tanks-select.test.ts` (3 cards, labels, selected states, duplicate/solo),
     `hud-model.test.ts` (Bulwark shells/bumper/aim text), `test-bridge.test.ts`
     (snapshot field, Bulwark scenarios, chassis parsing), and mobile/touch
     tests for hidden Mine button and non-forced hold-fire.
   - Add or adjust focused e2e only where real browser/input/layout integration
     is needed (Tanks screen 3-card navigation/selection, `?tanks=bulwark`
     launch, touch Bulwark control visibility). Avoid brittle new e2e for
     mechanics already covered by sim tests.

## Done when

- Bulwark selectable/playable in solo, co-op, mixed and duplicate loadouts on
  keyboard, gamepad and touch paths without changing `Command`.
- HUD/bridge/scenarios expose the bumper state from world data only.
- `npm run verify:fast` is green; affected focused browser specs pass if run.
