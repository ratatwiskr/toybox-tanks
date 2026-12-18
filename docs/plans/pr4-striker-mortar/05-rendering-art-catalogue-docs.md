# 05 — Rendering, art, catalogue, docs, evidence

**Goal:** make the new rules legible and ship the PR with evidence. No new gameplay rules beyond what slices 01-04 and 04b defined.

**Current state:** completed locally at `378057d` on
`feature/83-pr4-add-striker-and-mortar-player-vehicles`; all PR4 slices are implemented
and `CI=1 npm run verify` is green. Owner playtest additions are folded in below. The
floor preview uses 04b's pure `arcLandingPoint` and final blast value.

## Depends on

Slices 01–04 and 04b complete and green.

## Scope

### Renderer (`src/render/renderer.ts`)

Read-only visualizations from world state:

- Mines: owner rim (P1 blue/P2 orange), Prankster keeps current look; unarmed = unarmed sprite/no ring; armed = faint blast-radius ring (52px, ~18% alpha); fuse blink 2Hz ramp to 6Hz over last 1.5s; warning (0.35s) shakes, red pulsing ring at 6Hz, blast radius fully drawn. Detonation uses existing explosion layers/decal.
- Mortar: show the **same `pom-marker` used for incoming shots** at `arcLandingPoint(...)` from the moment of press (tap = `minRange`), so the floor symbol already means "where this shot lands". Player arcs overlay a blue (P1) / orange (P2) ring + crosshair on the existing red SVG; Lobber markers stay red. No threshold ring (obsolete since tap = min-range lob). Add a dashed guide tank->marker, dashed blast ring at `MORTAR_WEAPON.blast` (04b) in player color with 12% fill, max-range tick; cooldown ring under tank refills. In flight: keep the bomb/pom sprite and lift; add a gray ground shadow at the un-lifted `(x,y)` and a scale/lift "zoom" cue keyed to `1 - flight/life`; landing marker keeps the player color and pulses faster in last 0.3s. Muzzle = existing effect. Range follows hold duration, so the floor cue reads "hold longer / release sooner", not stick drag distance. The 1.25 s post-shot ground lock (04b D6) needs no new visual: the cooldown ring and stationary tank already show it.
- Tank art id: `tankArtId(tank)` keyed by `(chassis, id/faction)`. Mortar procedural fallback (shorter, wider barrel) when SVG missing. Keep P1/P2 label above tank.
- Optional cleanup commit (only if safe): remove dead enemy `maxHp > 1` pip block.

### Assets

- Owner supplied `tank-mortar.svg` (P1 blue) and a 64×64 artillery shell, kept unedited.
  Registered as `tank-mortar-p1`, `tank-mortar-p2` (documented recolor). Direct
  Striker shells keep the straight bullet silhouette (`shell-player/p2/enemy`) with
  owner/enemy accent colors; Mortar arcs and Lobber poms use the mortar-round
  silhouette (`shell-mortar-p1/p2` for player arcs, `pom` for enemy lob) with
  owner/enemy accent colors. No gameplay geometry changes and no new procedural
  fallback for these paths; pre-existing fallbacks elsewhere were left alone.
- Register in `src/render/asset-manifest.ts`, preload in `src/main.ts`, update
  `svg-loader.test.ts`, `renderer.test.ts` and the real-glob `svg-loader.spec.ts`.

### Test bridge / visual scenes

- Add scenarios/scenes used by catalogue: `ui-tanks-coop`, `ui-tanks-solo`, `ui-level-select-tanks-chip`, `ui-cleared-swap`, `ui-defeat-tanks`, `ui-hud-striker-mortar`, `ui-hud-compact-844x390-mixed`, `mortar-threshold-ring`, `mortar-charge-landing-ring`, `mortar-arc-in-flight`, `mortar-pulled-back-landing`, `mine-armed-radius`, `mine-warning`, `mine-chain-three`, `touch-landscape-mortar` (mobile). (Names can be adjusted to existing catalogue conventions, but cover the same states.)
- Slice 04 already added `ui-tanks` and `ui-hud-mortar` to the registry; reconcile those names with this list when implementing 05 (no duplicate IDs).
- Extend `tests/visual/catalogue-support.ts` only; no separate renderer/fake fullscreen/fixed sleeps.
- The supplied artillery-shell asset is in scope for player arcs; no audio work in this slice
  (owner decisions; see [`FUTURE-IDEAS.md`](./FUTURE-IDEAS.md)).

### Docs

- `docs/progress.md`: only real status/evidence if needed; keep current-state only (AGENTS). #49 rule says PR descriptions instead for roadmap #49 work — follow that.
- `docs/architecture.md`: mention chassis/loadout, shared blast, mine/arc entities/events, gesture state as sim-owned.
- `docs/verification.md`: add PR 4 manual/hardware NOT RUN checklist.
- ADR 0007 `docs/adr/0007-chassis-shootable-mines-and-arcs.md` (short): records D2-D11, links #83, Striker-no-mine == PR 3 player, pre-pivot/PR3 history remains in git/main.
- `README.md`: controls/loadout note (G / `/` lays mine; tap/hold mortar).
- `AGENTS.md`: only if durable rule changed (chassis exist, mines shootable by any armed-shell rule, arcs not cancellable, detonation removed). Merge into existing sections; no bloat.

### Release evidence

- `npm run test:release`, `npm run build:single`, `npm run build:context`.
- Smoke-test offline single HTML via `file://`: title, Tanks screen, Striker mine chain, Mortar lob, retry.
- Attach artifact in PR description; record commands/results/SHA.

### PR / tracker

- Prepare PR description per spec template (accepted rules D1-D20 including playtest overrides, tested SHA/commands/results, artifact, behavior changes, room-impact table, hardware NOT RUN, next decision).
- Draft #83 tracker update in `.tmp/github/issue-83.md` (git-ignored) for owner to post.

## Tests

- SVG loader/manifest tests for new assets.
- Visual catalogue tests pass/capture as configured.
- Existing menu-layout/hud-layout/mobile-layout specs updated for new screens/states.

## Session workflow

- Continue on the PR 4 feature branch. Commit locally with `Refs #83`.
- Tick checklist before ending session; record verification evidence.

## Checklist

- [x] Mine/mortar visual states rendered (read-only from state)
- [x] Floor aim preview reuses incoming `pom-marker` + P1/P2 color overlay; in-flight bomb shadow/zoom from 04b state (no new rules)
- [x] Mortar SVGs + manifest/preload/svg-loader tests; direct shells kept as bullet silhouette, arcs/poms as mortar-round silhouette (owner/enemy accent colors). No procedural fallback added for these paths (pre-existing fallbacks left alone). Claws are a separate `clamps` SVG layer drawn only while locked/charging (`e9e3a30`).
- [x] Catalogue scenes added/updated; slice 04 registry names reconciled (development evidence, not approved baselines)
- [x] Docs/ADR/README/AGENTS updates (durable only): ADR 0007, architecture, verification, README, progress, AGENTS
- [x] `maps:check`, `test:coverage`, `test:e2e`, `test:visual`, `test:release`, `build:single/context` recorded in `docs/progress.md`
- [x] Offline single HTML `file://` smoke recorded via `test:release` (`single.spec.ts`); manual interactive smoke NOT RUN
- [x] PR draft `.tmp/github/pr-92.md` + `.tmp/github/issue-83.md` prepared (not posted)

Evidence at `378057d`: `npm run verify:fast` exit 0; `CI=1 npm run verify` exit 0
(maps 19 rooms / 0 invalid / 44 warnings, coverage 511 tests with all thresholds met,
e2e 147 passed, candidate capture 1 passed, release 14 passed); `CI=1 npm run
test:browsers` exit 0 (9 across three engines); `capture:visual:baseline` exit 0 and
`test:visual:compare` exit 0 (75 scenes). Non-CI standalone `test:coverage` hit the
30 s global timeout on the golden replay and `test:release` hit the known
`fullscreen-review-clip` flake; both passed under CI=1 conditions. Logs are under
`.tmp/`. No config, test or assertion was weakened.

## Done when

- Visual states are inspectable via catalogue scenes (not approved baselines).
- Docs/ADR reflect actual rules.
- Full verification commands recorded; PR draft ready.
