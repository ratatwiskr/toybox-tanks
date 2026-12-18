# 02 — Rendering, HUD, bridge (TDD/contract)

**Goal:** make revive state visible/testable without changing sim rules.

## Depends on

Slice 01.

## Work

1. **Renderer (`src/render/renderer.ts`)**
   - Keep dead player visible as wreck but, when revive is possible/active (co-op, one alive, one dead, charge unused), draw a readable progress ring/arc around wreck using `reviveProgress / REVIVE.hold`.
   - Show a subtle "reviving" cue (e.g. pulsing ring/key/halo) only while progress > 0.
   - Keep existing `invuln` ring for protection (already drawn); optionally tune alpha/color only if needed for clarity (art-only, no geometry/gameplay change).
   - Do not make wreck block/collectible; no new collision.

2. **HUD / overlay (`src/presentation/hud-model.ts`, `src/main.ts`, `src/style.css`)**
   - HUD: for a dead co-op player when revive is available, show status like `OUT · REVIVE` / progress hint; when charge used, `OUT`.
   - Keep solo behavior unchanged (`Repairs on room completion` / existing OUT semantics).
   - Pause/defeat/cleared copy only if needed; avoid churn. Defeat text should remain truthful. Cleared overlay currently says "Both tanks are repaired." — make co-op-one-dead case truthful (e.g. "Both tanks are ready for the next room." / keep "repaired" only when appropriate) without adding noise.
   - No new controls/buttons; no command-model change.

3. **Test bridge (`src/test-bridge.ts`, `visual-scenes.ts`)**
   - Add revive fields to snapshots as needed (`reviveUsed`, per-player `reviveProgress`).
   - Add a deterministic scenario (e.g. `revive-progress` / extend `disabled-player`) that positions one alive and one dead player with charge available, and optionally mid-progress/protected variants.
   - Keep bridge test-build only.

4. **Input/mobile**
   - No new controls. Verify touch hold-fire/alt state is unaffected.

## Tests

- Update/add renderer unit tests for wreck progress ring and protection rendering.
- Update HUD model tests for dead/revive-available/used/protected states.
- Update bridge tests for snapshot/scenario shape.
- E2e smoke only if text/selector changes require it.

## Done when

- Visual state is readable from world state only.
- `npm run verify:fast` green.
