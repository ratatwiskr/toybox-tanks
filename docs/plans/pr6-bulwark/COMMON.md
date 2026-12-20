# PR 6 — Common context: Bulwark

Read this before touching code. It contains the shared context and the proposed
rule settlements for issue #83 PR 6.

## Goal

Add Bulwark, a ~100 px/s chassis with the same initial magazine/gap/recharge as
Striker, direct shells that do not bounce off walls, and a passive 90° hull-front
bumper. The bumper deflects one qualifying direct shell from any party, then
shows a 3.5 s cooldown. It should anchor a lane or cover a revive without adding
a new button or command field. Bulwark has no mines; its lower offense comes
from non-bouncing shots, not from a special deflecting weapon.

## Locked constraints

- Keep `Command` unchanged (`x,y,turn,fire,aim?,alt?`). No new input fields,
  buttons or adapter state for the bumper.
- Sim stays DOM/Node-free, deterministic and fixed-step. No real-time reads,
  scheduling, drawing, device polling or `Math.random`.
- Default ruleset remains ADR 0006: 1 HP, lethal teammate fire, 2-shell magazine
  (0.35 s gap, 1.1 s per-shell recharge), one permanent-wall bounce for ordinary
  shells, no post-hit invulnerability, shared retry under 1 s, defeat wins a
  same-step final trade. Bulwark-fired shells are the explicit PR 6 exception:
  they have zero wall bounces.
- Do not retune rooms, add rooms, or reorder `MAPS` in PR 6. Room rebalance is
  deferred until after PR 6.
- Preserve existing invariants: free 2D movement, normalized diagonals,
  independent turret aim, persistent direction, fixed logical arena, shared
  revive rules (ADR 0008), cork rules (ADR 0002), and existing enemy behavior.
- Do not implement darts/Rocket/Trickshot, wall-slam damage, multi-HP trading,
  progress persistence or other backlog items in this PR.
- Use TDD for behavior-asserting tests. No weakened tests, `any`, disabled
  checks or silent config changes. `npm run verify:fast` green per slice;
  full checks per `docs/verification.md` before handoff.
- `Refs #83` only. No GitHub writes; put drafts under `.tmp/github/`.

## Owner decisions and open confirmations

Settled by the owner (2026-12-20):

- **Facing reference:** hull orientation, not turret aim. The bumper follows the
  direction the tank last drove, not `Tank.angle`. This requires promoting the
  player hull heading from presentation state (`body-heading.ts` WeakMap) into
  sim state before the bumper work.
- **Mines:** no mines (`mineStock: 0`, `alt` ignored, touch Mine button and HUD
  mine pips hidden). Bulwark trades Striker's mines for the bumper.
- **Incoming rounds:** direct shells only. Mortar arcs, Lobber poms, mines and
  all blasts bypass the bumper. The current player Mortar is lob-only, so no
  player Mortar round qualifies as a direct shell today.
- **Parties:** any party, including own shells after owner grace and teammate
  shells, because friendly fire is on. Keep the existing `canHit` eligibility
  rules; do not add an enemy-only or teammate-only filter.
- **Speed:** keep `~100 px/s`; do not slow Bulwark to balance the bumper.
- **Offense (clarified 2026-12-20):** Bulwark fires direct shells that never
  bounce off permanent walls (`maxBounces: 0`). This is the intended offensive
  penalty, so do not give Bulwark a wall bounce or a special deflecting shot.
  Its shells can still be deflected once by any ready Bulwark bumper because
  they remain direct shells from a party; deflection does not add a wall bounce.

Recommended defaults still to confirm before slice 01:

1. **Bounce budget and zero-bounce Bulwark shells:** direct shells carry a
   wall-bounce allowance (`maxBounces`: 1 for Striker/enemy shells, 0 for
   Bulwark-fired shells) and a used-bounce count (`shell.bounces`, starts 0).
   Wall contact removes the shell when `bounces >= maxBounces`; otherwise it
   reflects and increments `bounces`. A front-arc bumper hit is allowed only
   when `bounces === 0`; deflection sets `bounces = 1` (one deflection per
   shell) and starts cooldown. So an ordinary Striker/enemy shell loses its wall
   bounce after a deflection, a wall-bounced or already-deflected shell resolves
   as a normal lethal tank hit and does not start cooldown, and a Bulwark shell
   can be deflected once from any party (including own after grace) but always
   dies at the next wall. Deflection never grants a wall bounce. Confirm this
   reading and the field split.
2. **Hull turning rule:** hull heading follows actual movement with the same
   small threshold the body art uses today. It stays on the last heading when
   standing still, paused, or fully blocked by a wall. Initial heading is up
   (`-π/2`). Confirm that a blocked move should not turn the shield; changing
   that would also change when the hull sprite turns.
3. **Cooldown and arc tuning:** start with the issue numbers, 90° total arc and
   3.5 s cooldown, and test them. If Bulwark still feels too strong, tune
   cooldown first (3.5 → 4.0 s), then arc width (90° → 70°). Never lower speed.
   Only a successful deflection starts the cooldown.
4. **Revive reset:** completing a revive clears `bumperCooldown` to 0, like
   other timers reset by `completeRevive`. Revive protection still blocks damage
   but does not disable a ready bumper.
5. **Art:** preserve a distinct procedural Bulwark fallback and Canvas-drawn
   bumper overlay. Add `tank-bulwark` SVGs only if the owner provides/approves
   them; do not add manifest entries without files.

## Settled rule decisions (defaults)

### D1 — Chassis stats

Add `'bulwark'` to `ChassisId` and `CHASSIS` in `src/sim/chassis.ts`.

| Stat              | Value                                         |
| ----------------- | --------------------------------------------- |
| speed             | 100 px/s (do not reduce for balance)          |
| shellSpeed        | `CONFIG.shellSpeed` (260)                     |
| firingCooldown    | `CONFIG.firingCooldown` (0.35 s)              |
| magazineSize      | `CONFIG.magazineSize` (2)                     |
| shellRechargeTime | `CONFIG.shellRechargeTime` (1.1 s)            |
| shell wall bounce | 0 (Bulwark-fired shells die at first wall)    |
| mineStock         | 0 (settled; no mines, `alt` ignored)          |
| hull facing       | actual movement direction; starts up (`-π/2`) |
| bumper arc        | 90° total (±45° / ±π/4 around hull heading)   |
| bumper cooldown   | 3.5 s started by a successful deflection      |

Keep tuning in `src/sim/chassis.ts` (single explicit table), not scattered
literals. `DEFAULT_LOADOUT` remains `['striker', 'striker']`. `parseLoadout`
accepts Bulwark in either slot; solo uses P1.

### D2 — Facing and front arc

- Facing direction is the player's hull heading, stored in sim state. Add
  `Tank.hullAngle` (or promote the existing player heading) initialized to
  `-Math.PI / 2`. `Tank.angle` remains the independent turret aim and never
  drives the bumper.
- Update hull heading inside `stepWorld` from the actual displacement after
  movement, using the same threshold as `bodyHeading` today
  (`MIN_BODY_TURN_DISTANCE`). Update it before firing and shell advance in the
  same fixed step, so a movement command can turn the shield before incoming
  shells resolve that step. Keep the last heading when stationary, paused, fully
  blocked, or disabled. Preserve a fresh initial heading on new worlds/retry.
- `bodyHeading`/renderer must read this sim state for players so the drawn hull
  and bumper always agree with collision. Keep enemy hull presentation as it is
  today. Remove the duplicate presentation WeakMap or make it a thin read-only
  adapter; do not keep two sources of truth.
- The bumper arc is the sector between `hullAngle - π/4` and
  `hullAngle + π/4`, inclusive.
- Qualification uses the shell entry point on the tank circle:
  `atan2(hitY - tank.y, hitX - tank.x)` relative to `hullAngle`, normalized to
  `[-π, π]`. Within ±π/4 is a bumper hit; outside is a side/rear tank hit.
- Angle wrapping across ±π must work. Use the same tank circle radius as
  `rayCircle` (`tank.r + CONFIG.shellRadius`); do not add a separate collider or
  change gameplay geometry.
- Only alive Bulwark players have an active bumper. Enemies never have a
  Bulwark chassis. Dead wrecks keep existing non-solid/non-targetable behavior
  and cannot deflect.
- Draw the shield overlay centered on `hullAngle`, not on `Tank.angle`, so the
  visible arc always matches the sim and the hull art. The turret aim guide and
  the bumper must read as separate UI elements.

### D3 — Qualifying shots and immunity

- The bumper handles direct shells only: current `Shell` entities from any
  party — player Striker/Bulwark shells and enemy sentry/roamer/bruiser shells
  — subject to `canHit` below. Bulwark-fired shells qualify even though their
  `maxBounces` is 0; they are still direct shells.
- Mortar arcs (`pom.kind === 'arc'`), Lobber poms (`pom.kind === 'pom'`), mines
  and all blast damage bypass the bumper. The current player Mortar is lob-only,
  so it produces no direct shell; its arcs still use the normal blast rules when
  they land in front of or on a Bulwark.
- Eligibility uses the existing `canHit(shell, tank, CONFIG)` rules: a dead
  tank cannot be hit or deflect; an own shell before `ownerGrace` is inert and
  passes through as today; after grace it is eligible to hit and deflect.
- Bumper readiness: `tank.chassis === 'bulwark'`, `tank.alive`, and
  `tank.bumperCooldown <= 1e-8`. While on cooldown, direct shells resolve as
  normal tank hits (lethal at 1 HP) with no deflection.
- Future darts (Rocket/Trickshot) do not exist yet. When added as direct shells
  with zero bounce, the issue says Bulwark deflects darts too; keep the bumper
  check on the direct-shell path so future dart shells inherit it unless their
  own slice explicitly excludes it.

### D4 — Deflection path and feedback

On a qualifying contact (ready bumper, front arc, `shell.bounces === 0`,
`canHit` true):

1. Compute the contact point `(hitX, hitY)` on the tank circle at the earliest
   tank-contact fraction.
2. Use the bumper normal `(cos(tank.hullAngle), sin(tank.hullAngle))` — a flat
   front plate, not a radial normal from the contact point.
3. Reflect velocity with the existing `reflect(vx, vy, nx, ny)`. Preserve shell
   speed, `id`, `owner`, `faction`, and `age`. The shell stays owned by its
   original shooter; the Bulwark never becomes its owner.
4. Place the shell at the contact point plus `CONFIG.separationEpsilon` along
   the bumper normal so it does not immediately re-hit the same tank.
5. Set `shell.bounces += 1` (marks the shell as deflected and spends any wall
   bounce) and `tank.bumperCooldown = BULWARK_BUMPER.cooldown`. Do not change
   `shell.maxBounces`.
6. Consume the remaining travel of the current step in the same `advanceShell`
   loop, using normal earliest-contact rules for terrain, mines, tanks and
   cork. Preserve the existing bounded `CONFIG.maxProjectileContacts` guard; a
   deflection counts as one contact iteration.
7. Emit feedback: `ricochet` effect at the contact point with angle
   `atan2(ny, nx)`, a `Bumper · <tank.id>` log entry, and a new sim event
   `{ type: 'bumper', id: tank.id }`. Restore `record` order deterministically.

Do not create a new shell entity. Do not increment `world.bounces` for a bumper
deflection; keep that counter for permanent-wall bounces. Use `shell.maxBounces`
for the wall-bounce allowance and `shell.bounces` for the used-bounce/deflection
count.

### D5 — Bounce budget and zero-bounce shots (recommended; confirm)

- Direct shells carry `maxBounces`: 1 for Striker and enemy shells, 0 for
  Bulwark-fired shells. `shell.bounces` starts at 0.
- Permanent wall contact: if `hit.ambiguous || shell.bounces >= shell.maxBounces`,
  remove the shell without reflection. Otherwise reflect it, increment
  `shell.bounces`, and increment `world.bounces`. Bulwark's shells therefore
  never bounce off a wall (`0 >= 0`) and never add to `world.bounces`.
- Deflection: only a shell with `shell.bounces === 0` qualifies, regardless of
  whether its `maxBounces` is 1 or 0. A qualifying deflection sets
  `shell.bounces = 1` and starts the 3.5 s cooldown. This gives every direct
  shell one deflection at most.
- For a Striker or enemy shell, a deflection spends its wall bounce, so its
  next wall contact removes it. A wall-bounced shell (`bounces === 1`) or an
  already-deflected shell is not deflectable; at a ready Bulwark's front arc it
  resolves as a normal lethal tank hit and does not start cooldown.
- For a Bulwark shell (`maxBounces === 0`), the first wall contact removes it
  even before any deflection. It can still be deflected once from the front arc
  (from any party, including own after grace), setting `bounces = 1`, but that
  deflection never grants a wall bounce and it cannot be deflected a second
  time.
- A deflected shell that hits a tank damages it under the existing shell rules
  (banked hits remain lethal), and its next permanent-wall contact removes it
  as usual. A second Bulwark cannot re-deflect it because `bounces` is 1.
- This bounds deflection chains and makes bank/side shots a readable counter to
  the shield. No extra shield-hit counter is added; `bounces > 0` is also the
  renderer's existing "bounce/spent" ring marker. Fresh Bulwark shells start at
  `bounces === 0`, so they show no ring until deflected.

### D6 — Cooldown and reset

- Add `Tank.bumperCooldown: number` (seconds remaining; 0 means ready) next to
  the existing per-tank timers. Initialize to 0 in `createTank`.
- Decrement every fixed step in the shared tank-timer loop, clamped to 0
  (`config.fixedStep` based; pause/focus loss stops the sim so the timer freezes).
- Only a successful deflection starts the cooldown (`3.5` s). Non-qualifying
  hits, side/rear hits, misses, arcs, poms, mines and blasts do not start it.
- A shell hitting when the bumper is on cooldown deals normal damage; the
  cooldown is not refreshed.
- Retry/new room/`createWorld`/revive completion reset `bumperCooldown` to 0.
  Outcome commit stops the sim; new worlds are fresh. `discardGestures` is
  unchanged.

### D7 — Ownership and friendly fire

- Keep the original shell owner/faction through deflection. A deflected enemy
  shell can kill enemies/players per normal friendly-fire rules; a deflected
  teammate shell can hurt teammates/enemies; an own shell after grace can be
  deflected and later hit its owner per `canHit` age rules.
- Bulwark fires direct shells with `maxBounces: 0` and no special deflection
  property. They cannot bounce off walls and cannot gain a wall bounce from a
  bumper deflection. They remain eligible for one front-arc deflection from any
  party because they are direct party shells. Deflection never creates a new
  shell, changes owner/faction, grants a wall bounce, or turns the round into a
  "Bulwark shot". The deflecting tank is recorded only in the `bumper` event/log,
  not by rewriting shell ownership.
- A protected revived Bulwark (`invuln > 0`) still has a working bumper if
  ready; deflection and cooldown happen normally. If the bumper is on cooldown,
  the shell resolves against the tank and damage is blocked by protection as
  today (shell still consumed).
- Enemy-on-enemy fire and existing shell-cancel behavior are unchanged.

### D8 — Simultaneous contacts and priority

- `resolveShellCollisions` still runs before shell advance each step. If two
  direct shells would touch mid-air before either reaches terrain/tank/bumper
  limits, they cancel first under existing rules.
- Within `advanceShell`, keep existing earliest-contact precedence: terrain at
  exact ties wins, the mine/tank comparison keeps `mineHitT < tankHitT - 1e-7`,
  and tank contacts use `tankHitT < terrain.t - 1e-7`. A bumper deflection is a
  tank contact for ordering; it does not get a separate earlier surface.
- If the earliest tank contact is a Bulwark and qualifies, deflect instead of
  damaging. If the contact is outside the front arc or the bumper is on cooldown
  or `bounces >= 1`, resolve as a normal tank hit.
- Ties between two tanks on the same ray keep existing iteration order
  (players in sorted id order, then enemies in creation order); the first
  eligible tank contact wins.
- Shells advance in stable `world.shells` order (creation/id order). The first
  qualifying deflection sets `bumperCooldown` immediately, so a second shell
  arriving later in the same fixed step (or the next step) sees the cooldown and
  resolves as a normal hit. Do not use a separate per-step deflection quota; the
  cooldown state is the quota.
- A newly deflected shell can hit something else later in the same step using
  normal rules. Shell-vs-shell cancellation does not run again mid-step; it
  runs again at the start of the next fixed step. Tests must lock this ordering.
- Bounded processing: `CONFIG.maxProjectileContacts` still caps contact
  iterations per `advanceShell` call.

### D9 — Loadout, input and HUD

- Update every two-chassis assumption: `ChassisId`/`isChassisId`,
  `parseLoadout`, `?tanks=bulwark,...`, test-bridge `resolveLoadout` (use
  `isChassisId`, not a hardcoded striker/mortar check), `main.ts` tank-pick
  allowlist and keyboard column mapping, `tanks-select` card/name/silhouette,
  `hud-model` chassis label/branch, `renderer` tank art mapping, and
  `mobile.setPlayerChassis`.
- Tanks screen shows three cards per row (Striker, Mortar, Bulwark) with
  Bulwark copy explaining the front bumper and cooldown. Keyboard/pad
  Left/Right walks all three columns. Duplicate/mixed/solo selections work.
- Bulwark direct fire behaves like Striker (press-to-shoot, normal touch
  hold-fire option, not Mortar's forced hold-fire gesture). No new command
  fields or input state. If no mines, `alt` is ignored (extend the `world.ts`
  gate beyond `chassis.id !== 'mortar'` to the chassis/mine policy), the touch
  Mine button is hidden, and HUD mine pips are hidden.
- HUD shows Bulwark's 2-shell magazine and a bumper ready/cooldown readout
  (minimal add to `HudStatus`/`hudAimText`); no layout rewrite. Base all HUD
  state on copied world state only.

### D10 — Rendering and art

- Draw a clear 90° bumper arc/plate around alive Bulwarks, centered on
  `hullAngle`, using the P1/P2 owner color. Draw it on the hull front and keep
  it visually distinct from the dashed turret aim guide. Show ready versus
  cooldown clearly (for example a bright ready arc and a dim/empty arc plus
  progress ring while cooling down). No bumper on dead wrecks.
- Use the existing `ricochet` effect/audio-cue path for deflection feedback;
  reuse an existing sound mapping rather than adding an audio asset. No new
  effects or confetti.
- Distinct Bulwark hull/turret: preserve a first-class procedural fallback
  (heavier body/shield plate, P1/P2 colors) so gameplay works without art. If
  owner supplies/approves `tank-bulwark` SVGs, add them through the normal
  manifest/preload/split-layer path; never change collision geometry for art.
- The bumper overlay is Canvas-drawn from sim state so the drawn arc always
  matches the collision arc and cooldown. Rendering stays read-only.

### D11 — Test bridge, events and docs

- Add `bumperCooldown` and `hullAngle` to copied tank snapshots and
  `{ type: 'bumper', id }` to `SimulationEvent`; update every exhaustive switch
  (currently
  `src/audio/events.ts` and any new ones) and audio event tests.
- Add deterministic bridge/visual scenarios such as `bulwark-deflect` and
  `bulwark-cooldown` with stable, copied snapshots. Keep the bridge test-build
  only and out of release builds.
- Add ADR 0009 recording the settled Bulwark rules. Update `docs/architecture.md`
  (sim contract), `docs/verification.md` (new bridge scenario names if listed),
  `README.md` (three chassis and controls), and `docs/progress.md` with actual
  current-state evidence. Keep plan files as implementation guidance, not a dev
  log.

### D12 — Out of scope

No room rebalance/addition/reorder, no enemy/dart additions, no default loadout
change, no wall-slam, no multi-HP, no progress persistence, no aim-guide
deflection preview (bounce preview stays deferred), no new controls, no
networking or asset/package infrastructure. List rooms that become easier or
harder for the PR's balance notes; do not fix them here.

## Sim state and constants (planned)

```ts
// src/sim/chassis.ts
export type ChassisId = 'striker' | 'mortar' | 'bulwark';
// ChassisSpec gains wallBounces: 0 | 1
// (Striker 1, Mortar 1 though it fires no direct shell, Bulwark 0)
export const BULWARK: ChassisSpec = {
  id: 'bulwark',
  speed: 100,
  shellSpeed: CONFIG.shellSpeed,
  firingCooldown: CONFIG.firingCooldown,
  magazineSize: CONFIG.magazineSize,
  shellRechargeTime: CONFIG.shellRechargeTime,
  mineStock: 0,
  mineLayCooldown: 0.5,
  wallBounces: 0,
};
export const BULWARK_BUMPER = {
  arc: Math.PI / 2,
  cooldown: 3.5,
} as const;

// src/sim/types.ts
// Tank:
bumperCooldown: number; // 0 = ready; seconds remaining otherwise
hullAngle: number; // player hull facing; starts -PI/2
// Shell:
maxBounces: number; // 1 for ordinary direct shells, 0 for Bulwark-fired shells
// SimulationEvent union:
| { readonly type: 'bumper'; readonly id: string }
```

In `fireDirectShell`, set `Shell.maxBounces` from the shooter: player Bulwark
`0`, other players and enemy shells `1`. `Shell.bounces` still starts at `0`.

Keep one helper/implementation for arc qualification and reflection in the sim
(in `combat.ts` or a small `src/sim/bulwark.ts`), used by shell advance and
tests via normal sim exports; do not duplicate the rule in the renderer or
bridge fixtures.

## Edge cases to test

- Facing: hull heading comes from actual movement, starts up, stays when
  stationary/paused/blocked/disabled, and is independent of turret aim; turret
  rotation never turns the bumper. Dead-center hit deflects; +45° and -45°
  boundary hits deflect deterministically; just outside ±45° and rear/side hits
  kill normally; angle wraps across ±π.
- Deflection math: head-on reverses; oblique reflects across the facing normal;
  speed preserved; id/owner/faction/age preserved; `shell.bounces` 0→1 while
  `shell.maxBounces` is unchanged; `world.bounces` unchanged; separation prevents
  immediate re-contact; remaining travel continues in the same step and can hit
  wall/cork/tank/mine.
- Zero-bounce shots: a fresh Bulwark shell has `maxBounces === 0` and
  `bounces === 0`; its first permanent-wall contact removes it with no
  reflection and no `world.bounces` increment. A front-arc bumper can still
  deflect it once (including own after grace or teammate fire), setting
  `bounces = 1`; after that deflection it still dies at the next wall and cannot
  be deflected again.
- Budget: a wall-bounced ordinary shell (`bounces === 1`) hitting a ready bumper
  kills the Bulwark and does not start cooldown; a deflected ordinary shell
  loses its wall bounce on its next wall contact; a deflected shell hitting
  another Bulwark is a normal lethal hit; no infinite deflection chains.
- Cooldown: successful deflection sets 3.5 s; a second shell in the same fixed
  step is lethal; further front hits during cooldown are lethal; the bumper
  returns after exact 3.5 s of fixed steps; misses/side hits/arcs/mines do not
  start cooldown; pause/focus loss freezes the timer; retry/new world/revive
  reset it.
- Immunity: player Mortar arcs and Lobber poms still kill/consume via blast
  rules; mine blasts still damage; bumper does not block blasts or modify cork/
  wall/shell-collision rules.
- Ownership: enemy shell deflected back can kill enemy/players per `canHit`;
  teammate shell deflects and can hurt teammates; own shell before grace is
  inert and passes through, after grace is eligible to deflect and hit owner;
  dead wreck cannot deflect; revive protection still blocks damage when the
  bumper is on cooldown and still allows deflection when ready.
- Simultaneous/priority: shell-shell cancel before bumper; terrain exact tie
  wins; mine strictly earlier detonates; two shells same step deterministic by
  shell order; two tanks at same distance keep existing tank order; contact
  iteration stays bounded by `maxProjectileContacts`.
- Reset/snapshot: fresh world/retry `bumperCooldown === 0`; copied bridge
  snapshots do not expose mutable state; PR4 Striker golden replay fixture is
  unchanged (no Bulwark in default loadout, no new snapshot fields added to it).
- Chassis/loadout: speed 100; magazine/gap/recharge identical to Striker; no
  mines/alt on default Bulwark; `parseLoadout` accepts Bulwark in both slots;
  solo uses P1; duplicate Bulwark pairs work.
- Input: Bulwark uses press-to-shoot; touch hold-fire remains optional; touch
  Mine button hidden and no forced Mortar hold behavior; `?tanks=bulwark,...`
  works; focus/pause clears input as before.

## Hazard map

| Hazard                                          | Where                                                                                                                                                        | Plan                                                                                                                                                                                                                                                      |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Two-chassis hardcodes                           | `chassis.ts`, `main.ts` (`colOf`, click allowlist), `test-bridge.ts resolveLoadout`, `mobile.ts`, `tanks-select.ts`, `hud-model.ts`, `renderer.ts tankArtId` | Update every one; use `isChassisId` and a shared column/order source; slice 02.                                                                                                                                                                           |
| Hull heading is presentation-only               | `presentation/body-heading.ts` WeakMap; `Tank.heading` unused for players                                                                                    | Owner settled hull facing. Promote player hull heading into sim (`hullAngle`), update from actual movement in `stepWorld`, read it in `bodyHeading`/renderer; keep enemy hull presentation unchanged. Slice 01.                                           |
| Earliest-contact priority and bounds            | `combat.ts advanceShell`                                                                                                                                     | Add bumper branch inside existing tank contact; preserve terrain/mine/tie priority and contact cap.                                                                                                                                                       |
| Shell-shell resolution runs once before advance | `combat.ts resolveShellCollisions` / `world.ts`                                                                                                              | Keep ordering; document/test that newly deflected shells cancel from the next step.                                                                                                                                                                       |
| Shell bounce budget and zero-bounce shots       | `chassis.ts`, `combat.ts fireDirectShell`/`shellWallContact`, `Shell.bounces`/`maxBounces`                                                                   | Give Bulwark-fired shells `maxBounces: 0` so wall contact always removes them; ordinary shells get 1. Only `bounces === 0` deflects; deflection sets `bounces = 1`; wall contact reflects only when `bounces < maxBounces`; do not reuse `world.bounces`. |
| Firing cooldown vs bumper cooldown              | `Tank.cooldown` vs new `Tank.bumperCooldown`                                                                                                                 | Separate fields; add shared timer decrement; clear in `completeRevive`; initialize/reset everywhere.                                                                                                                                                      |
| Exhaustive sim event switches                   | `audio/events.ts` (+ any new switch)                                                                                                                         | Add `bumper` event; update audio mapping/tests; reuse existing bounce sound or explicit null.                                                                                                                                                             |
| `alt` gate only excludes Mortar                 | `world.ts` (`chassis.id !== 'mortar'`), `mobile.ts`, `hud-model.ts`                                                                                          | Gate mines/alt by Striker/mineStock policy; hide touch button and pips for Bulwark; preserve Mortar.                                                                                                                                                      |
| Three-card layout / keyboard navigation         | `tanks-select.ts`, `styles.css`, `main.ts` (`colOf`, max column)                                                                                             | Three cards, 3-column grid, dynamic col mapping, e2e/layout checks.                                                                                                                                                                                       |
| Asset manifest/preload requires files           | `render/asset-manifest.ts`, `main.ts preloadSvgArtwork`, loader tests                                                                                        | Keep procedural fallback; add SVGs only with actual files and matching manifest/preload updates.                                                                                                                                                          |
| Golden replay fixture                           | `tests/fixtures/pr4-striker-replay.json`, `tests/unit/pr4-striker-replay.test.ts`                                                                            | Default loadout unchanged; do not alter replay snapshot; confirm fixture still matches after slice 01.                                                                                                                                                    |
| Stale "Striker or Mortar" copy and scene IDs    | `README.md`, `tanks-select.ts`, `docs/verification.md`, visual catalogue                                                                                     | Update in slices 02/03; compare catalogue before replacing; record scenes as dev evidence, not approval.                                                                                                                                                  |

## Files likely touched

Sim: `src/sim/chassis.ts`, `src/sim/types.ts`, `src/sim/combat.ts`, `src/sim/world.ts`,
optional `src/sim/bulwark.ts`, `src/audio/events.ts`, `src/presentation/body-heading.ts`
(promoted to read sim state).
App/input/UI: `src/presentation/tanks-select.ts`, `src/presentation/hud-model.ts`,
`src/main.ts`, `src/input/mobile.ts`, `src/styles.css` (and `index.html` only if
needed).
Render/bridge/catalogue: `src/render/renderer.ts`, `src/render/asset-manifest.ts`
(only with real SVGs), `src/visual-scenes.ts`, `src/test-bridge.ts`,
`tests/visual/catalogue-support.ts`, optional `tests/visual/catalogue-mobile.ts`.
Tests: `tests/unit/chassis.test.ts`, `tests/unit/loadout.test.ts`,
`tests/unit/collision.test.ts`, `tests/unit/combat.test.ts` or new
`tests/unit/bulwark.test.ts`,
`tests/unit/body-heading.test.ts`, `tests/unit/body-heading-wiring.test.ts`,
`tests/unit/world.test.ts`, `tests/unit/revive.test.ts`, `tests/unit/hud-model.test.ts`,
`tests/unit/tanks-select.test.ts`, `tests/unit/test-bridge.test.ts`,
`tests/unit/visual-scenes.test.ts`, `tests/unit/audio-events.test.ts`,
`tests/unit/renderer.test.ts`, relevant e2e layout/input specs.
Docs: `docs/adr/0009-bulwark-bumper.md`, `docs/architecture.md`, `docs/verification.md`,
`README.md`, `docs/progress.md`, and local `.tmp/github/` drafts.

## Verification and evidence

Per slice: focused tests while iterating, then `npm run verify:fast`.
Before handoff / full PR: `npm run maps:check`, `npm run verify`, and
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npm run test:browsers`
when browser/UI paths changed (browser suites sequentially; use the launcher's
browser cache). Build and smoke-test the offline single HTML (`npm run test:release`
includes release builds including `dist-single/index.html` through `file://`).

Visual work: run `npm run test:visual:compare` against the existing checkpoint
before replacing anything; use `npm run capture:visual:baseline` only when the
assignment includes catalogue refresh; record scene IDs, commands, exits and
artifacts. Development catalogue output is not aesthetic approval (ADR 0001).
Hardware/real-device checks (two physical pads, phone touch feel, shared-keyboard
rollover, real Safari/iOS, live cue overlap) remain **NOT RUN** unless actually
performed. Record tested SHA, exact commands, exits, artifacts, and any blockers;
never describe an unrun check as passed.
