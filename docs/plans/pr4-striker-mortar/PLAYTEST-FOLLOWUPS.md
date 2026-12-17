# PR4 — playtest follow-ups (planning record)

**Current state:** slice 04 is committed locally as `2a89e37` ("WIP UI for tank select");
the playtest rules are not implemented yet. The owner playtested the in-progress build on
2026-12-16/17 and supplied seven notes, then added two refinements on 2026-12-17.

**Next decision:** none. All flagged rules are settled below; implementation can resume with
04b. Stop and ask on #83 if a new ambiguity appears — do not guess.

This file records the partition and decisions only. Actionable plans:

- [`04b-mortar-gameplay.md`](./04b-mortar-gameplay.md) — new sim-only slice, **before** 05.
- [`05-rendering-art-catalogue-docs.md`](./05-rendering-art-catalogue-docs.md) — extended with playtest visuals; no new rules.
- [`FUTURE-IDEAS.md`](./FUTURE-IDEAS.md) — rough concepts, **not for implementation now**.

## Partition of the notes

| Playtest note                                                                  | Destination  | Why                                                                      |
| ------------------------------------------------------------------------------ | ------------ | ------------------------------------------------------------------------ |
| Floor target preview for mortar aim                                            | 05 (visual)  | Renderer reads sim state; needs the pure landing helper from 04b.        |
| Use the existing incoming-shot target marker, colored per Mortar player        | 05 (visual)  | Reuse `pom-marker`; overlay P1 blue / P2 orange so two Mortars differ.   |
| No aiming/firing while driving                                                 | 04b (sim)    | New player-visible rule, lowest test at sim layer; 05 forbids new rules. |
| Post-shot ground lock so tap shots have a cost; also applies to Lobber enemies | 04b (sim)    | New player-visible rule; 1.25 s, starts at launch.                       |
| Mortar looks identical to Striker                                              | 05 (visual)  | Already in the existing slice 05 plan (new hull/turret SVGs).            |
| Sounds missing                                                                 | Future ideas | Separate audio pass; explicitly "another slice" by the owner.            |
| Bomb vs rocket/artillery + shadow/zoom                                         | 05 (visual)  | Locked below: keep bomb, add shadow/zoom, no new shell art in PR4.       |
| Mortar damage identical to mines                                               | 04b (sim)    | Currently unequal: 46 vs 72 blast; cork/chain rules differ.              |
| Mortar only uses its mortar, no Striker shells                                 | 04b (sim)    | Removes `fireMortarTap`; supersedes a slice 03 decision.                 |

Nothing new goes into slice 04: all notes are sim, renderer/art, or audio work.

## Decisions locked with the owner

1. **Short Mortar tap (<0.25 s hold) = minimum-range lob.** Any press/release lobs;
   hold duration raises range from `minRange`. Rejects "tap does nothing" and "keep tap as
   a direct shell".
2. **Keep the bomb/pom projectile sprite.** Add a gray floor shadow and a scale/lift "zoom"
   cue while it flies. No rocket/artillery-shell art in this PR.
3. **Post-shot ground lock = 1.25 s**, after every Mortar launch including a tap, and after every
   Lobber enemy lob. Starts on launch; the shooter cannot drive, turn, aim or fire (and
   Mortar `alt` is disabled anyway) until it expires. Freezing at release keeps the
   "choose your spot before shooting" trade-off symmetric for player and enemy.
4. **Disable `alt` (G / backtick / pad X) for Mortar.** Touch already hides the mine button
   and the HUD hides mine pips; this makes "solely use its mortar" consistent everywhere.
5. **Reuse the existing `pom-marker` for both the aim preview and incoming shots.** Draw it
   at `arcLandingPoint(...)` from the moment of press (min range on a tap), and overlay a
   blue (P1) or orange (P2) ring + crosshair in player color. Lobber markers stay red. No
   new tinted SVG assets in PR4.
6. **"Drag further or nearer" means hold longer / release sooner.** Touch range is set by
   hold duration (`fireHeld`); stick magnitude only gates `fire` on/off. Literal
   drag-distance range control is a rough future concept, not 04b/05.

## Inconsistencies found while planning (resolved here)

- **Obsolete threshold ring:** slice 05's plan showed a ring for `fireHeld < 0.25`. With
  tap = min-range lob (decision 1) there is no threshold to teach; show the landing marker
  from press instead.
- **Stale D8 numbers:** `COMMON.md` still lists the slice 03 direct-shell stats (150 px/s,
  1.0 s cooldown) even though D17 removes them. Mark them superseded and remove unused
  `MORTAR_WEAPON` fields in 04b.
- **Shared `groundLock` field:** `Tank.groundLock` exists but only `updateEnemy` decrements it, and
  nothing currently sets it. It is the natural ground lock state, but the decrement must move
  to the shared per-tank tick (or be removed from `updateEnemy`) so enemies do not decay
  twice and players get the same behavior.
- **Golden replay contains one Lobber** (rooms 1/5/9/19 fixture) but no poms. A ground lock set
  only at `spawnPom` should leave that fixture unchanged; verify it after 04b. If it does
  change, stop and report — do not silently re-baseline the golden replay.
- **Blast parity scope:** player Mortar arcs get full mine parity (72 radius, close-cork
  destroy / edge-chip, chain radius = blast); enemy Lobber poms keep r46 chip behavior.
  Ground lock parity does not imply blast parity for enemies.
