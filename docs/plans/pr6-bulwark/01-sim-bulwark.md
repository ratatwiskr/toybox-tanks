# 01 — Sim Bulwark rules (TDD)

**Goal:** implement the Bulwark chassis, its zero-wall-bounce shells, and bumper
rules in the simulation with tests that lock the settled PR 6 decisions.

## Depends on

Settled owner decisions at the top of `COMMON.md` (hull facing, no mines, direct
shells only, any party including own, no speed reduction, Bulwark-fired shells
have no wall bounce). Confirm the remaining recommended defaults (bounce-budget
field split, blocked-move hull turning, cooldown/arc numbers, revive reset, art)
before starting.
Recheck the base SHA and working tree; PR 5 / #93 is merged (plan base `main` @
`46cb60a`).

## Work

1. **Promote player hull heading into sim state (`src/sim/types.ts`,
   `src/sim/world.ts`, `src/presentation/body-heading.ts`)**
   - Add `hullAngle: number` to `Tank`, initialized to `-Math.PI / 2` in
     `createTank`. `Tank.angle` stays turret aim and never drives the bumper.
   - Update `hullAngle` inside `stepWorld` from the player's actual displacement
     after movement, using the same threshold as `bodyHeading` today
     (`MIN_BODY_TURN_DISTANCE`, based on actual moved distance, not raw command).
     Update it before firing and shell advance in the same fixed step so a
     movement command can turn the shield before incoming shells resolve that
     step.
   - Keep the last heading when stationary, paused, fully blocked by a wall, or
     disabled. Keep it across revive (the wreck and the revived tank face the
     same way); new worlds/retry get the fresh initial heading. Restart/retry
     must not reuse an old heading.
   - Make `bodyHeading`/renderer read the sim field for players so the drawn hull
     and bumper match collision. Keep enemy hull presentation as it is today.
     Remove the duplicate WeakMap or leave one thin read-only adapter; do not
     keep two sources of truth. `advanceWorld` must not update hull heading a
     second time.
   - Update `tests/unit/body-heading.test.ts`,
     `tests/unit/body-heading-wiring.test.ts`, and renderer tests for the new
     source of truth, including turret-only input not turning the hull, blocked
     moves, pause, disabled players, both players, revive, and fresh worlds.

2. **Chassis constants (`src/sim/chassis.ts`)**
   - Extend `ChassisId` with `'bulwark'`; add `wallBounces: 0 | 1` to
     `ChassisSpec` (Striker 1, Mortar 1 though it fires no direct shell, Bulwark
     0); update `isChassisId`, `CHASSIS`, and `BULWARK` stats (speed 100,
     Striker shell speed/magazine/gap/recharge, `mineStock: 0`,
     `wallBounces: 0`). Do not slow Bulwark for balance.
   - Add `BULWARK_BUMPER = { arc: Math.PI / 2, cooldown: 3.5 } as const` (or
     equivalent single-source tuning table) in `chassis.ts`. Deflection uses
     the shell's bounce marker (`shell.bounces` 0 → 1); no separate deflection
     quota.
   - Keep `DEFAULT_LOADOUT = ['striker', 'striker']` and existing Striker/
     Mortar behavior unchanged.

3. **Bumper state and reset**
   - Add `bumperCooldown: number` to `Tank` in `src/sim/types.ts`, initialized to
     0 in `createTank`. Enemies also carry 0 but never qualify (chassis gate).
   - Add a shared per-tank timer decrement in `stepWorld` (same loop as
     `cooldown`/`invuln`/`groundLock`), clamped to 0, using fixed-step `dt`.
   - Clear `bumperCooldown` in `completeRevive` (revive reset decision). New
     world/retry already creates fresh tanks; confirm `commitOutcome` stops the
     sim and new rooms reset it. `discardGestures` stays unchanged.

4. **Bumper decision helper**
   - Add one small sim helper (in `combat.ts` or a new `src/sim/bulwark.ts`) for:
     - readiness (`chassis === 'bulwark'`, `alive`, `bumperCooldown <= 1e-8`);
     - front-arc qualification from a contact point relative to the hull
       heading `hullAngle` (inclusive ±`arc/2`, wrapped across ±π);
     - eligibility (`shell.bounces === 0`, `canHit(shell, tank, CONFIG)`).
   - Keep the arc/reflection rule in one place; renderer and bridge read state
     and must not duplicate gameplay logic.
   - Add `maxBounces: number` to `Shell` in `src/sim/types.ts`. In
     `fireDirectShell`, set it from the shooter: Bulwark player shells get `0`,
     all other player shells and enemy shells get `1`. Existing construction
     sites and test helpers must provide it (default `1` for ordinary shells).

5. **Shell wall bounce and advance hook (`src/sim/combat.ts`)**
   - In `shellWallContact`, remove the shell when `hit.ambiguous` or
     `shell.bounces >= shell.maxBounces`; otherwise reflect and increment both
     `shell.bounces` and `world.bounces`. Bulwark-fired shells therefore have no
     wall bounce and never add to `world.bounces`.
   - In the existing tank-contact branch of `advanceShell`, after finding the
     earliest tank contact, check bumper qualification for that tank/shell.
   - If qualifying: reflect velocity about the hull facing normal
     `(cos(tank.hullAngle), sin(tank.hullAngle))` using `reflect`, place the
     shell at contact + `CONFIG.separationEpsilon` along that normal, increment
     `shell.bounces` to 1 (leaving `shell.maxBounces` unchanged), set
     `tank.bumperCooldown = 3.5`, emit feedback/event, and continue the
     remaining travel in the same loop subject to
     `CONFIG.maxProjectileContacts`. Do not increment `world.bounces`. Keep the
     shell's original `owner` and `faction`; do not create a new shell. A
     Bulwark's own shell (`maxBounces: 0`) can be deflected once when
     `bounces === 0`; the deflection never gives it a wall bounce.
   - If not qualifying (side/rear/cooldown, `bounces >= 1`, or `canHit` false):
     keep existing pass-through/damage and shell-removal behavior.
   - Only direct `Shell` entities qualify. Mortar arcs, Lobber poms, mines and
     blasts always bypass the bumper and keep their normal rules.
   - Preserve existing earliest-contact precedence for terrain, mines, tanks and
     exact ties; shell-shell resolution still runs before shell advance. Handle
     multiple shells deterministically in `world.shells` order; the first
     deflection sets cooldown immediately for later shells.
   - Add `{ type: 'bumper', id: string }` to `SimulationEvent`; update the
     exhaustive switch in `src/audio/events.ts` (map to an existing sound such
     as `bounce` or explicit `null`, no new audio asset) and audio event tests.
   - Emit a `ricochet` effect at the contact point with angle
     `atan2(normalY, normalX)` and a stable `Bumper · <id>` log entry.

6. **Mines/alt policy for no-mine Bulwark**
   - Ensure `alt` does not lay/detonate mines for Bulwark (`world.ts` currently
     excludes only `'mortar'`). Gate mines by the chassis mine policy/mineStock,
     preserve Striker mine behavior and Mortar's disabled alt.

7. **Tests (write first)**
   - Extend `tests/unit/chassis.test.ts` / `loadout.test.ts`: Bulwark stats
     (speed 100, no mines, same shell speed/magazine/gap/recharge as Striker,
     zero wall bounces), default loadout unchanged, parse accepts `bulwark` in
     either slot.
   - Focused hull-heading tests as listed in step 1.
   - New `tests/unit/bulwark.test.ts` (or focused additions to `combat.test.ts`):
     - hull-facing qualification: dead-center, ±45° boundaries, wrap-around,
       side/rear outside arc; turret-only rotation does not move the arc;
     - ready/front-arc qualification including blocked-move hull retention;
     - head-on and oblique reflection math, preserved speed/owner/faction/age,
       separation, remaining travel continuing into wall/cork/tank/mine;
     - zero-bounce shots: Bulwark shells start with `maxBounces === 0` and
       `bounces === 0`; the first wall contact removes them without reflection
       or a `world.bounces` increment; they can be deflected once from the front
       arc (from any party, including own after grace and teammate fire), setting
       `bounces = 1`; after deflection they still die at the next wall and cannot
       be deflected again;
     - bounce budget: wall-bounced or already-deflected shells are normal
       lethal hits and do not start cooldown; an ordinary deflected shell loses
       its wall bounce on its next wall contact; no repeat deflection chains; a
       deflected shell is never re-owned by Bulwark;
     - cooldown exactly 3.5 s of fixed steps, no refresh during cooldown, only
       successful deflection starts it, paused/frozen behavior;
     - immunity: arcs, poms, mines and blasts bypass bumper; direct shells still
       interact with cork/walls/shell-cancel unchanged;
     - ownership/friendly fire via `canHit`: enemy, teammate, own shell after
       grace, own shell before grace inert, dead wreck, revive protection with
       ready and cooling bumper, revive resets cooldown;
     - simultaneous contacts: shell-shell cancel first, terrain tie precedence,
       mine precedence, two shells in one step (first deflects, second lethal),
       bounded contact loop;
     - reset/revive/world creation and event/effect/log emission; deterministic
       repeated sequence; `tests/unit/revive.test.ts` updates for the reset;
     - PR4 golden replay stays unchanged (default Striker+Striker fixture).

## Done when

- Focused tests pass; `npm run verify:fast` is green.
- `npm run maps:check` is unchanged (no map edits in this slice).
- No UI/input/rendering art changes are required for this slice beyond reading
  the promoted hull heading; `Command` shape is unchanged.
