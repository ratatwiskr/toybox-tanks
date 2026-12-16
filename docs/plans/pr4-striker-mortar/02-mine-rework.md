# 02 — Mine rework (accepted rule changes + owner adjustment)

**Goal:** make mines readable/shareable hazards while keeping the old player control feel the owner confirmed in playtest: one active mine, remote detonation, 20s self-destruct, bigger blast.

## Depends on

Slice 01 (`ownerId`, `explodeBlast`, chassis/loadout plumbing).

## Owner adjustment (2026-12-16)

The earlier D2/D3/D6 draft in this slice was a misunderstanding and was reverted in code.
Owner-confirmed behavior (playtested):

- Unlimited mine uses/stock, but **only one active mine at a time** per player.
- Mine self-destructs by explosion (normal damage rules) after **20 seconds**.
- Pressing mine again **remotely detonates** the player's active mine.
- Mine splash radius increased.
- Mine blast **instantly destroys cork in close proximity** and only chips/damages cork near
  the blast edge (distance-based). All enemy/player vehicles still have 1 HP.

## Scope (as implemented)

### Sim

- Mine state fields: `ownerId`, `state`, `age`, `armLeft`, `fuseLeft`, `warnLeft`, `dead`.
- Laying/detonation (`altWeapon`): edge-triggered. If player has a live mine, second press
  detonates it. Otherwise lay a mine (if alive and mine cooldown allows). One active mine per
  owner; no finite stock/countdown in HUD. Player mine fuse is 20s from lay.
- `updateMines`: arm after 0.4s player / 0.4s enemy (`MINE.armPlayer`/`MINE.armEnemy`).
  Unarmed inert to shells/proximity but chain can schedule it via short fuse. Fuse expiry
  detonates immediately. Proximity (opposite faction only) detonates immediately.
- Shell interaction: any shell can trigger any _armed_ mine (owner/teammate/enemy). Shell
  consumed. Earliest-contact ordering preserved.
- `explodeBlast`: pre-blast terrain snapshot used for tank LOS and chain LOS (D7). Mine blast
  radius increased to 72. Mine cork damage is distance-based: close hit destroys cork, edge
  hit chips one hit; mortar/pom blasts keep normal one-hit chip. Chain sets short fuse
  (`0.12s`) for live mines in radius passing LOS.
- Events: `mine` event (`laid|warning|detonated`) in sim/types + exhaustive handlers +
  bridge/tests (warning event remains supported).

### UI/copy

- Mine button/touch label remains "Mine"; mobile aria-label is "Lay mine" in current input code.
- Prank Alley hint currently explains shooting mines and mine button lays a mine.

## Tests (TDD)

Updated/added unit tests cover: remote detonation, one-active-mine lay behavior, owner/enemy
shell triggering armed mine, arming inertness, chain short-fuse + LOS, 20s fuse self-destruct,
contact matrix, renderer/visual/test-bridge fixture shape.

## Risks / follow-ups

- Prankster mines still need explicit confirmation against any future mine-rule changes;
  current behavior/tests remain green under `verify:fast`.
- Hardware/mobile feel is NOT RUN (automated checks only).

## Session workflow

- Continue on the PR 4 feature branch. Commit locally with `Refs #83`.
- Tick checklist before ending session; record verification evidence.

## Checklist

- [x] Mine state/arming/fuse/one-active-mine/remote-detonation implemented (owner-adjusted D2/D3/D6)
- [x] Any armed shell can trigger any armed mine; unarmed inert to shells (D4)
- [x] Chain uses LOS + pre-blast snapshot ordering / short fuse (D7)
- [x] `mine` sim event + audio/bridge/tests wired
- [x] Mine blast radius increased; close cork destroyed / edge cork chipped
- [x] Updated tests pass; `npm run verify:fast` recorded; `npm run maps:check` run by owner (warnings only, OK)

## Evidence (local)

- Branch/commit: `feature/83-pr4-add-striker-and-mortar-player-vehicles` @ `f380937` (local, not pushed).
- `npm run verify:fast` — exit 0 (format/lint/typecheck/unit passed; 51 files, 452 tests).
- `npm run maps:check` — run by owner, reported OK (warnings only).
- Playtest — owner confirmed behavior matches intent.
- NOT RUN: Playwright e2e/browser suites, visual capture/compare/report, release build/single-HTML smoke, real device/Safari/hardware gamepad checks.

## Done when

- Old mine behavior requested by owner is restored (one active, remote detonate, 20s fuse).
- Mines remain shootable/chain-safe per implemented rules.
- `npm run verify:fast` green; `npm run maps:check` OK (owner).
