# 02 — Mine rework (accepted rule changes)

**Goal:** make Striker mines the PR 4 tool: finite, readable, shootable by anyone, no remote detonation. Keep Prankster behavior stable except where spec requires shared rule consistency.

## Depends on

Slice 01 (`ownerId`, `explodeBlast`, chassis/loadout plumbing).

## Scope

### Sim

- Mine state fields: `ownerId`, `state`/derived booleans as needed, `age`, `armed` timing, `warnLeft`/warning state, `fuseLeft` (9.0s for player mines), keep `fuse` compatibility only if needed internally. Initialize/reset fully.
- Laying (`altWeapon`/mine-lay path): only Striker (or chassis with mines). Edge-triggered lay only. Refuse when dead, stock 0, active own mines >= 2, lay gap < 0.5s, or another live mine within 24px of lay point. No cooldown recharge after blast. Successful lay decrements stock, sets lay-gap timer (`mineCooldown` repurposed as lay gap for players; Prankster keeps current cooldown semantics).
- `updateMines`: arm after 0.4s. Unarmed inert to shells/proximity but can be chain-scheduled. Fuse countdown from lay; at 0 enter 0.35s warning (non-cancellable). Proximity (opposite faction only) enters warning. Warning expiry detonates. Shell hit on armed mine detonates instantly.
- Shell interaction: any shell can trigger any _armed_ mine (remove faction==shell.faction skip). Shell consumed. Earliest-contact ordering preserved.
- `explodeBlast`: apply D7. Snapshot pre-blast terrain for tank LOS and chain LOS. Cork chip remains distance-to-cork-rect; mine chip uses 0.8*radius as before. Chain sets `fuseLeft=min(...)`/0.12s for any live mine in radius passing LOS.
- Prankster mines: keep instant proximity (warning 0) and no fuse unless explicitly required; but apply shared shell-trigger/arming/chain rules that spec states ("applies to enemy mines too, for one rule"). Confirm via tests.
- Events: add `mine` event (`laid|warning|detonated`) to sim/types + exhaustive handlers (`audio/events.ts` returns null) + bridge/tests.

### UI/copy that must move with rule

- `src/input/mobile.ts` Mine button aria-label -> "Lay mine" (and label stays Mine).
- `src/sim/maps.ts` Prank Alley hint updated (<=120 chars) to remove "press again to detonate" and explain shoot-to-trigger.

### Tests (TDD)

New `tests/unit/mines.test.ts` covering spec cases: lay limits/gap/spacing/wall fallback/dead/no cost on refusal; arming inertness; shell triggers by owner/teammate/enemy; proximity opposite-faction only; warning/fuse timing; chain delay+LOS+bounded+deterministic order; defeat-wins final-trade chain case; reset/retry restores stock. Update contact-matrix, world reset, enemies, combat, bridge, audio-events tests.

## Risks

- Breaking Prankster behavior. Keep Prankster tests green; add explicit case for enemy mine shell-trigger/warning policy per D4/D5.
- Changing mine cooldown field meaning. Rename/repurpose carefully (`mineCooldown` currently means recharge for player, cooldown for prankster) — prefer a clear name if touch is local, or document in code.

## Session workflow

- Continue on the PR 4 feature branch. Commit locally with `Refs #83`.
- Tick checklist before ending session; record verification evidence.

## Checklist

- [ ] Mine state/stock/lay-gap/spacing/arming/warning/fuse implemented (D2-D6)
- [ ] Any armed shell can trigger any armed mine; unarmed inert to shells (D4)
- [ ] Chain uses LOS + pre-blast snapshot ordering (D7)
- [ ] `mine` sim event + audio/bridge/tests wired
- [ ] Prank Alley hint + mine button aria updated
- [ ] New/updated tests pass; `npm run verify:fast` + `npm run maps:check` recorded

## Done when

- Old press-to-detonate path removed.
- Mines behave per D2–D7.
- `npm run verify:fast` and `npm run maps:check` green.
