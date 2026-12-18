# 03 — Second room, visual catalogue, docs (evidence)

**Goal:** add the authored teaching room and leave durable evidence/docs.

## Depends on

Slices 01-02.

## Work

1. **Second authored room (`src/sim/maps.ts`)**
   - Append one new `MapData` entry to the end of `MAPS`.
   - Preserve all existing room names/order/grids.
   - Design intent: co-op revive lesson (a recoverable mistake near pressure, but not a free win). Must be valid in solo too.
   - Set `expectedEnemies` accurately; pass validator.
   - Add/adjust map tests for count/ordering as needed (avoid brittle full-campaign snapshots unless already present).

2. **Visual catalogue / evidence**
   - Add catalogue scenes for revive wreck/progress/protection and the new room start (desktop/mobile as appropriate) in `src/visual-scenes.ts` and `tests/visual/catalogue-support.ts`.
   - Run `npm run capture:visual:baseline` / compare workflow as appropriate; compare before replacing `docs/visual-catalogue/current/`.
   - Record scene IDs, commands, exit codes, artifacts. The capture is dev evidence, not aesthetic approval.

3. **Docs**
   - `docs/adr/0008-shared-revive.md` — record locked rules (range, hold, interruption, wreck collision/targeting, protection actions, outcome ordering, one charge per room, room clear restores both).
   - `docs/architecture.md` — mention revive state/timing in sim contract.
   - `docs/progress.md` — refresh stale post-PR4 state and record PR 5 active/evidence (current-state only).
   - `docs/verification.md` / `README.md` only if durable user-facing/test-surface text needs it.
   - Do not add devlog.

4. **PR draft / handoff artifacts (local, git-ignored)**
   - `.tmp/github/pr-<n>.md` or `.tmp/github/pr-83-pr5.md` with exact proposed text.
   - If useful, a short handoff in `.tmp/handoffs/` (git-ignored).

## Tests / verification

- `npm run maps:check` — exits 0.
- `npm run verify:fast` after doc/map/scene changes.
- `CI=1 PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` before handoff.
- `npm run capture:visual:baseline` / `npm run test:visual:compare` for catalogue work (compare before replace).
- Record any NOT RUN (real gamepads/touch/Safari-iOS/manual feel).

## Done when

- New room appended, validator green.
- Catalogue refreshed as development evidence (not aesthetic approval).
- ADR/progress/architecture updated.
- Full verify green or exact failures/blockers recorded.
