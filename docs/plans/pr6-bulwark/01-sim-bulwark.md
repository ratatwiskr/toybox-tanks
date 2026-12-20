# 01 — Sim Bulwark rules (TDD)

**Goal:** implement the Bulwark chassis and bumper rules in the simulation with
tests that lock the settled PR 6 decisions.

## Depends on

Nothing code-wise, but confirm the owner decisions at the top of `COMMON.md`
before starting. Recheck the base SHA and working tree; PR 5 / #93 is merged
(plan base `main` @ `46cb60a`).

## Work

1. **Chassis constants (`src/sim/chassis.ts`)**
   - Extend `ChassisId` with `'bulwark'`; update `isChassisId`, `CHASSIS`, and
     `BULWARK` stats (speed 100, Striker shell speed/magazine/gap/recharge,
     `mineStock: 0` per default recommendation).
   - Add `BULWARK_BUMPER = { arc: Math.PI / 2, cooldown: 3.5 } as const` (or
     equivalent single-source tuning table) in `chassis.ts`.
   - Keep `DEFAULT_LOADOUT = ['striker', 'striker']` and existing Striker/
     Mortar values unchanged.

2. **State and reset**
   - Add `bumperCooldown: number` to `Tank` in `src/sim/types.ts`, initialized to
     0 in `createTank`. Enemies also carry 0 but never qualify (chassis gate).
   - Add a shared per-tank timer decrement in `stepWorld` (same loop as
     `cooldown`/`invuln`/`groundLock`), clamped to 0, using fixed-step `dt`.
   - Clear `bumperCooldown` in `completeRevive` (revive reset decision). New
     world/retry already creates fresh tanks; confirm `commitOutcome` stops the
     sim and new rooms reset it. `discardGestures` stays unchanged.

3. **Bumper decision helper**
   - Add one small sim helper (in `combat.ts` or a new `src/sim/bulwark.ts`) for:
     - readiness (`chassis === 'bulwark'`, `alive`, `bumperCooldown <= 1e-8`);
     - front-arc qualification from a contact point relative to `Tank.angle`
       (inclusive ±`arc/2`, wrapped across ±π);
     - eligibility (`shell.bounces === 0`, `canHit(shell, tank, CONFIG)`).
   - Keep the arc/reflection rule in one place; renderer and bridge read state
     and must not duplicate gameplay logic.

4. **Shell advance hook (`src/sim/combat.ts`)**
   - In the existing tank-contact branch of `advanceShell`, after finding the
     earliest tank contact, check bumper qualification for that tank/shell.
   - If qualifying: reflect velocity about the facing normal
     `(cos(tank.angle), sin(tank.angle))` using `reflect`, place the shell at
     contact + `CONFIG.separationEpsilon` along that normal, increment
     `shell.bounces` to 1, set `tank.bumperCooldown = 3.5`, emit feedback/event,
     and continue the remaining travel in the same loop subject to
     `CONFIG.maxProjectileContacts`. Do not increment `world.bounces`.
   - If not qualifying (side/rear/cooldown/bounces≥1): keep existing damage and
     shell-removal behavior.
   - Preserve existing earliest-contact precedence for terrain, mines, tanks and
     exact ties; shell-shell resolution still runs before shell advance. Handle
     multiple shells deterministically in `world.shells` order; the first
     deflection sets cooldown immediately for later shells.
   - Add `{ type: 'bumper', id: string }` to `SimulationEvent`; update the
     exhaustive switch in `src/audio/events.ts` (map to an existing sound such
     as `bounce` or explicit `null`, no new audio asset) and audio event tests.
   - Emit a `ricochet` effect at the contact point with angle
     `atan2(normalY, normalX)` and a stable `Bumper · <id>` log entry.

5. **Mines/alt policy for default no-mine Bulwark**
   - Ensure `alt` does not lay/detonate mines for Bulwark when the no-mine
     default applies (`world.ts` currently excludes only `'mortar'`). Preserve
     Striker mine behavior and Mortar's disabled alt.

6. **Tests (write first)**
   - Extend `tests/unit/chassis.test.ts` / `loadout.test.ts`: Bulwark stats,
     default loadout unchanged, parse accepts `bulwark` in either slot.
   - New `tests/unit/bulwark.test.ts` (or focused additions to `combat.test.ts`):
     - ready/front-arc qualification including ±45° boundaries, wrap-around and
       outside-arc side/rear hits;
     - head-on and oblique reflection math, preserved speed/owner/faction/age,
       separation, remaining travel continuing into wall/cork/tank/mine;
     - bounce budget: wall-bounced or already-deflected shells are normal
       lethal hits and do not start cooldown; next wall contact removes a
       deflected shell; no repeat deflection chains;
     - cooldown exactly 3.5 s of fixed steps, no refresh during cooldown, only
       successful deflection starts it, paused/frozen behavior;
     - immunity: arcs, poms, mines and blasts bypass bumper; direct shells still
       interact with cork/walls/shell-cancel unchanged;
     - ownership/friendly fire via `canHit`: enemy, teammate, own shell after
       grace, own shell before grace inert, dead wreck, revive protection with
       ready and cooling bumper;
     - simultaneous contacts: shell-shell cancel first, terrain tie precedence,
       mine precedence, two shells in one step (first deflects, second lethal),
       bounded contact loop;
     - reset/revive/world creation and event/effect/log emission; deterministic
       repeated sequence; `tests/unit/revive.test.ts` updates for the reset;
     - PR4 golden replay stays unchanged (default Striker+Striker fixture).

## Done when

- Focused tests pass; `npm run verify:fast` is green.
- `npm run maps:check` is unchanged (no map edits in this slice).
- No UI/input/rendering changes are required for this slice; `Command` shape is
  unchanged.
