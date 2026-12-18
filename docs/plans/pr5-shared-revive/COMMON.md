# PR 5 — Common context (read every session)

## Goal

Land issue #83 PR 5: shared revive plus one appended authored room. Co-op gets one second chance per room without making death soft or adding a new command.

## Locked product/tech constraints

- Keep `Command` unchanged (`x,y,turn,fire,aim?,alt?`). No revive button/field.
- Sim stays DOM/Node-free, deterministic, fixed-step. No `Math.random`/clock reads.
- `evaluateOutcome()` same-tick rule stays: defeat wins over victory. Outcome commits once.
- Room clear / next room restores both players (fresh world already does this). Retry stays shared and under 1 s.
- Existing room order/names/grids unchanged; append exactly one new authored room.
- No tank-tank blocking/pushing. No gameplay geometry changes for art.
- TDD for behavior changes; `npm run verify:fast` green before handoff; full verify per `docs/verification.md` before handoff.
- `Refs #83` only; no GitHub writes.

## Recommended decisions (confirm before coding; record final choice in ADR/PR)

These resolve the issue's required definition points. If the owner chooses differently, update this section and the affected slice before coding.

1. **Trigger (hold meaning):** automatic proximity hold. No button. While co-op is `playing`, one partner is alive, one is a dead wreck, and revive charge is unused, the living partner accumulates revive progress while within `REVIVE.range` of the wreck center. This satisfies "hold" as sustained position commitment without command-model changes.
2. **Range:** `REVIVE.range = 36` px (`CONFIG.tankRadius * 2.4`), center-to-center. Close/readable, touch-friendly.
3. **Progress / interruption:** `REVIVE.hold = 1.5` s. Progress accumulates only while in range and reviver is alive; leaving range **pauses** progress (does not reset). Progress resets on room load/retry, on revive completion, and when both players are dead. Paused/menu/focus-loss naturally pauses because sim does not step.
4. **Wreck collision/targeting:** wreck remains where the player died, visible, non-solid (no movement blocking; no tank-tank collision), and non-targetable (`alive === false` remains the gate for shell hits/blasts/mine proximity). It does not block shells, poms, mines, or explosions.
5. **Actions during protection:** revived player returns to normal control immediately (move/aim/fire/alt/chassis rules unchanged) with `REVIVE.protection = 0.5` s protection. Protection blocks qualifying damage from shells, mine blasts, and pom/arc blasts by making `damage()` a no-op while `invuln > 0`. Projectiles/blasts that hit a protected tank are still consumed/resolved normally; only HP/loss is prevented. Protection does **not** make the tank intangible to movement and does not prevent AI from targeting it.
6. **Outcome ordering:** defeat is committed only when all players are dead. Revive can only happen while one player is alive, so no revive is possible in a true both-dead state. Revive progress/completion is evaluated after player movement/command application (post-move positions) and before enemy AI/mines/shell advance/pom resolution in the same fixed step; damage resolved later that step can still kill the reviver or the just-revived tank (protected only if protection timer was set by that revive). Same-tick defeat-over-victory remains unchanged. A room can be cleared while one player is dead (survivor kills last enemy); revive is not required then and next room restores both via fresh world.
7. **Second authored room:** append one new map to the end of `MAPS` (do not reorder/rename existing rooms). The room should make revive spacing/cooperation legible in co-op and remain valid in solo.

## Sim state (planned)

Keep state explicit/plain data.

```ts
// world
reviveUsed: boolean; // one shared charge per room, co-op only

// tank (player-relevant; enemies keep defaults)
reviveProgress: number; // 0..REVIVE.hold, meaningful only while dead in co-op
```

Reuse existing fields:

- `tank.alive/hp/x/y/angle/heading` for wreck position and restored player.
- `tank.invuln` as the protection timer. **Only revive sets it > 0.** Normal hits still do not set invuln. `damage()` must respect `invuln > 0` so revive protection actually works (this is the PR 5 behavior change; update old "no invulnerability gate" tests/comments to the new rule). `canHit()` stays based on alive/faction/owner-grace; a protected tank can still be struck so shells/blasts resolve and are consumed, but `damage()` returns false with no HP/event/state change.

No new `Command` fields. No new input adapter state.

## Tuning constants (planned, single source)

Add to `src/config.ts` (or a small `src/sim/revive.ts` constants block only if it stays sim-only; prefer config for discoverability):

```ts
reviveHold: 1.5,
reviveRange: 36,
reviveProtection: 0.5,
reviveChargesPerRoom: 1,
```

Values are PR 5 tuning defaults, not hidden invariants; keep them named and tested.

## Revive completion reset (planned)

When revive completes:

- `deadPlayer.alive = true`, `hp = maxHp` (1).
- position/angle/heading remain at wreck pose.
- `vx = vy = 0`, `charge = 0`, `groundLock = 0`, `cooldown = 0`.
- `ammo = magazineSize`, `ammoRecharge = 0` (fresh magazine; avoids weird empty-mag revive).
- keep `mines` as-is (resource already spent) and `mineCooldown` as-is/<= current? prefer keep current mineCooldown to avoid free extra mine; do not grant extra mines.
- clear gesture/weapon state: `fireHeld = null`, `firePrev = true`, `altPrev = false`, `hurt = 0`.
- `invuln = REVIVE.protection`.
- `world.reviveUsed = true`; both players' `reviveProgress = 0`.
- record event/log (`revive`/UI-friendly event; see slice 01).

## Edge cases to test

- Solo mode: no revive progress, no charge consumption.
- Co-op: one dead, one alive, in range for <1.5s then leaves => progress pauses.
- Re-enter range => resumes from paused progress.
- Reviver dies during hold => no revive; defeat evaluates normally.
- Both dead same tick => defeat, no revive.
- Revive completes, then revived player hit during protection => no damage; shell/blast is still consumed.
- Revive completes, protection expires => next qualifying hit disables.
- Mine/pom/arc blast hits protected revived player => no damage.
- Wreck is not hit by shells/blasts and does not block movement.
- Room clear with one player dead => next room loads both alive (fresh world); cleared copy remains truthful.
- Retry/restart reloads room fresh with charge available.
- Pause discards gestures but does not advance/revoke revive progress.
- Revive charge used once; dead again => no second revive.
- Protected revived player can still move/aim/fire/lay mine normally.
- Normal (non-revive) hits do not set invuln; only revive completion sets invuln.
- Appending one map keeps existing indices/order; tests using MAPS.length remain valid.

## Files likely touched

Sim: `src/config.ts`, `src/sim/types.ts`, `src/sim/world.ts`, `src/sim/combat.ts` (damage gate), maybe `src/sim/revive.ts` (only if it keeps world.ts readable).  
Render/UI: `src/render/renderer.ts`, `src/presentation/hud-model.ts`, `src/main.ts`, `src/style.css`, `index.html` only if needed.  
Bridge/catalogue: `src/test-bridge.ts`, `src/visual-scenes.ts`, `tests/visual/catalogue-support.ts`.  
Maps/content: `src/sim/maps.ts` (+ tests/maps-check expectations as needed).  
Docs: `docs/progress.md`, `docs/architecture.md`, `docs/verification.md` only if durable command/contract note needed, `docs/adr/0008-shared-revive.md`, `README.md` if player-visible controls/rules text needs it.

## Verification

Per slice: focused tests then `npm run verify:fast`.  
Before handoff: `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`.  
If touch/menu layout/browser behavior changed, also `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers` as required.  
Visuals: compare before replacing `docs/visual-catalogue/current/`; record commands/exits/artifacts; not aesthetic approval.
