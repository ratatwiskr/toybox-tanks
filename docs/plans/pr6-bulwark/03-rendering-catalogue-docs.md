# 03 — Rendering, visual catalogue, docs and evidence

**Goal:** make the Bulwark and its bumper readable, add development visual
evidence without claiming aesthetic approval, and record durable rules and
handoff evidence.

## Depends on

Slices 01–02 (sim rules, chassis selection, bridge snapshots/scenarios).

## Work

1. **Renderer (`src/render/renderer.ts`)**
   - Draw a readable bumper arc/plate around alive Bulwarks aligned with the
     hull heading (`hullAngle`): 90° total span, P1/P2 owner color, clear ready
     state. Draw it on the hull front and keep it distinct from the dashed
     turret aim guide so players see that the turret does not aim the shield.
     Draw a distinct cooldown state (dim/empty arc plus progress ring/arc using
     `bumperCooldown / BULWARK_BUMPER.cooldown`), and show nothing on dead
     wrecks. Keep it readable alongside the existing invuln/revive/Mortar
     rings; do not change collision geometry or draw gameplay predictions.
   - `tankArtId` currently falls back to Striker art for any non-Mortar player.
     Give Bulwark a distinct procedural fallback (heavier silhouette/shield
     plate, P1/P2 palette; optional split SVG path if real `tank-bulwark` assets
     are added with matching manifest/preload/loader updates — see owner
     confirmation 6 in `COMMON.md`). Do not register asset IDs without files.
   - Deflection feedback reuses the existing `ricochet` effect at the contact
     point with outward normal angle; no new effect art, confetti or audio asset
     is required. Keep the existing `bounces > 0` ring on deflected shells so
     players can see that the round has spent its bounce. Fresh Bulwark shells
     start at `bounces === 0` and never get the wall-bounce ring; a Bulwark shell
     shows the ring only after a bumper deflects it once. Renderer remains
     read-only and state-derived.

2. **Visual scenes and catalogue**
   - Add deterministic visual scenes (register in `src/visual-scenes.ts` and
     ensure `tests/visual/catalogue-support.ts` captures them) for:
     - `bulwark-ready` (shield arc in front, P1 or both owner colors as useful);
     - `bulwark-deflect` (reflected shell and ricochet/spark contact cue);
     - `bulwark-cooldown` (inactive/dim arc and cooldown ring, with HUD if
       relevant);
     - `ui-hud-bulwark` (HUD shells + bumper status, hidden mine pips);
     - `touch-landscape-bulwark` (compact layout, Mine button hidden, if the
       mobile catalogue covers chassis states).
   - Update existing catalogue scenes affected by a third chassis:
     `ui-tanks`, `ui-tanks-solo`, `ui-level-select-tanks-chip`, and any other
     layout scenes that show Tanks-screen cards.
   - `tests/unit/visual-scenes.test.ts` covers fixture determinism/registration;
     update it for new scenes.
   - Compare before replacing: run `npm run test:visual:compare` against the
     current checkpoint, inspect the report, then refresh with
     `npm run capture:visual:baseline` if the assignment includes catalogue
     updates. Record added/changed scene IDs, commands, exits and artifacts.
     Development catalogue updates are evidence, not approved baselines.

3. **Docs**
   - `docs/adr/0009-bulwark-bumper.md`: record the settled rules (hull facing,
     90° arc, direct-only qualification, any-party ownership including own
     shells, Bulwark shells with zero wall bounces, no mines, no speed
     reduction, reflection path, bounce budget/field split, cooldown, friendly
     fire, simultaneous ordering, revive/reset interactions, no room rebalance).
     State scope/limits and consequences; link to issue #83 and plan folder
     instead of duplicating rationale.
   - `docs/architecture.md`: update the sim contract and module table where
     Bulwark/bumper behavior and state are described (keep concise).
   - `docs/verification.md`: update the bridge scenario list and visual scene
     descriptions only if the new scenarios/scenes names belong there.
   - `README.md`: update chassis copy from Striker/Mortar to include Bulwark and
     its controls/cooldown/no-mine behavior; update `?tanks=` examples if shown.
   - `docs/progress.md`: current-state entry with actual evidence, commands,
     exits, artifacts and limits, per the repo rule (no historical log).

4. **Evidence and drafts**
   - Prepare local, git-ignored PR draft (`.tmp/github/pr-83-pr6.md`) and
     tracker update text (`.tmp/github/issue-83-pr6.md` or similar) with:
     accepted rule, tested SHA, commands/results, artifacts, hardware checks
     **NOT RUN**, and next decision. Do not attempt GitHub writes.
   - If blocked, write a bounded handoff under `.tmp/handoffs/` with exact
     context; do not commit it.

## Tests / verification

- `npm run maps:check` — exits 0; 20 rooms unchanged (no map edits/reorder).
- `npm run verify:fast` after renderer/scene/doc changes.
- `npm run verify` before handoff (includes coverage, e2e, candidate capture,
  release builds including offline single HTML smoke). Record exits and errors;
  never report an unrun or blocked check as passed.
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npm run test:browsers`
  when hosted-release browser behavior changed; browser suites sequential.
- `npm run test:visual:compare` before any catalogue replacement; record scene
  IDs, commands, exits, artifacts and that this is development evidence, not
  aesthetic approval.
  - Record **NOT RUN** items: two physical pads, phone touch feel, shared-keyboard
    rollover, real Safari/iOS, live cue overlap legibility, and manual playtest
    feel of the deflection/cooldown cadence and hull-facing shield control,
    including whether 3.5 s cooldown and 90° arc need tuning.

## Done when

- Bulwark and its bumper/cooldown are readable from world state only, with
  procedural fallback or approved SVGs.
- Catalogue scenes added/updated and compared; evidence recorded.
- ADR 0009 and docs updated; PR/tracker drafts present locally.
- Full verification green (or exact failures/blockers recorded) and offline
  single-HTML release checked.
