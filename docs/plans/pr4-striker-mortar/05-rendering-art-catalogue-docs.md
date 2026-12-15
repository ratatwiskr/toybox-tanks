# 05 — Rendering, art, catalogue, docs, evidence

**Goal:** make the new rules legible and ship the PR with evidence. No new gameplay rules beyond what slices 01-04 defined.

## Depends on

Slices 01-04 complete and green.

## Scope

### Renderer (`src/render/renderer.ts`)

Read-only visualizations from world state:

- Mines: owner rim (P1 blue/P2 orange), Prankster keeps current look; unarmed = unarmed sprite/no ring; armed = faint blast-radius ring (52px, ~18% alpha); fuse blink 2Hz ramp to 6Hz over last 1.5s; warning (0.35s) shakes, red pulsing ring at 6Hz, blast radius fully drawn. Detonation uses existing explosion layers/decal.
- Mortar: threshold ring while `fireHeld < 0.25` (thin arc, r22, clockwise). Charge >=0.25: dashed guide tank->landing marker, dashed blast ring r46 in player color with 12% fill, max-range tick, marker = pulled-back landing point. Cooldown ring under tank refills. In flight: reuse pom sprite/lift; color by shooter player color (enemy stays red); landing marker pulses faster in last 0.3s. Muzzle = existing effect.
- Tank art id: `tankArtId(tank)` keyed by `(chassis, id/faction)`. Mortar procedural fallback (shorter, wider barrel) when SVG missing. Keep P1/P2 label above tank.
- Optional cleanup commit (only if safe): remove dead enemy `maxHp > 1` pip block.

### Assets

- Add `tank-p1-mortar.svg`, `tank-p2-mortar.svg` (128x128, `hull`/`turret` groups, optional `windup-key` per contract). Shorter/heavier silhouette, wide short barrel.
- Register in `src/assets/asset-manifest.ts`, preload in `src/main.ts`, update `svg-loader.test.ts` and manifest expectations.

### Test bridge / visual scenes

- Add scenarios/scenes used by catalogue: `ui-tanks-coop`, `ui-tanks-solo`, `ui-level-select-tanks-chip`, `ui-cleared-swap`, `ui-defeat-tanks`, `ui-hud-striker-mortar`, `ui-hud-compact-844x390-mixed`, `mortar-threshold-ring`, `mortar-charge-landing-ring`, `mortar-arc-in-flight`, `mortar-pulled-back-landing`, `mine-armed-radius`, `mine-warning`, `mine-chain-three`, `touch-landscape-mortar` (mobile). (Names can be adjusted to existing catalogue conventions, but cover the same states.)
- Extend `tests/visual/catalogue-support.ts` only; no separate renderer/fake fullscreen/fixed sleeps.

### Docs

- `docs/progress.md`: only real status/evidence if needed; keep current-state only (AGENTS). #49 rule says PR descriptions instead for roadmap #49 work — follow that.
- `docs/architecture.md`: mention chassis/loadout, shared blast, mine/arc entities/events, gesture state as sim-owned.
- `docs/verification.md`: add PR 4 manual/hardware NOT RUN checklist.
- ADR 0007 `docs/decisions/0007-chassis-shootable-mines-and-arcs.md` (short): records D2-D11, links #83, Striker-no-mine == PR 3 player, pre-pivot/PR3 history remains in git/main.
- `README.md`: controls/loadout note (G / `/` lays mine; tap/hold mortar).
- `AGENTS.md`: only if durable rule changed (chassis exist, mines shootable by any armed-shell rule, arcs not cancellable, detonation removed). Merge into existing sections; no bloat.

### Release evidence

- `npm run test:release`, `npm run build:single`, `npm run build:context`.
- Smoke-test offline single HTML via `file://`: title, Tanks screen, Striker mine chain, Mortar lob, retry.
- Attach artifact in PR description; record commands/results/SHA.

### PR / tracker

- Prepare PR description per spec template (accepted rules D1-D15, tested SHA/commands/results, artifact, behavior changes, room-impact table, hardware NOT RUN, next decision).
- Draft #83 tracker update in `.tmp/github/issue-83.md` (git-ignored) for owner to post.

## Tests

- SVG loader/manifest tests for new assets.
- Visual catalogue tests pass/capture as configured.
- Existing menu-layout/hud-layout/mobile-layout specs updated for new screens/states.

## Session workflow

- Continue on the PR 4 feature branch. Commit locally with `Refs #83`.
- Tick checklist before ending session; record verification evidence.

## Checklist

- [ ] Mine/mortar visual states rendered (read-only from state)
- [ ] Mortar SVGs + manifest/preload/svg-loader tests + procedural fallback
- [ ] Catalogue scenes added/updated (not approved baselines)
- [ ] Docs/ADR/README/AGENTS updates (durable only)
- [ ] `maps:check`, `test:coverage`, `test:e2e`, `test:visual`, `test:release`, `build:single/context` recorded as run/not-run
- [ ] Offline single HTML `file://` smoke recorded
- [ ] PR draft + `.tmp/github/issue-83.md` prepared (not posted)

## Done when

- Visual states are inspectable via catalogue scenes (not approved baselines).
- Docs/ADR reflect actual rules.
- Full verification commands recorded; PR draft ready.
