# Toybox Tanks — current progress

Updated: 2026-12-23

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/50-campaign-and-horde-maps`: expanded campaign and horde map sets.

- `src/sim/map-data.ts` holds the authored plain-data grids; `src/sim/maps.ts`
  re-exports them and keeps validation, reachability markers, and placement rules
  unchanged after review against current mechanics (bumpers are solid, cork
  reachability keeps intact cork, spawn safety and horde gate checks fit).
- Campaign rooms are ordered by enemy/terrain pressure, retain or enhance the
  prior rooms, and add new rooms. Every campaign room includes an open sentry so
  a solo Decoy can bait ricochets or friendly fire, and every room after the
  opening room includes a co-op-only lowercase reinforcement. Horde arenas keep
  the original format with new gate layouts.
- Updated map, level-select, test-bridge, horde, and smoke assertions; regenerated
  `tests/fixtures/pr4-striker-replay.json`; added solo start scenes beside co-op
  start scenes for every campaign room and horde arena in
  `tests/visual/catalogue-support.ts`.
- Refreshed `docs/visual-catalogue/current/` with the development baseline capture
  covering every campaign and horde scene in solo and co-op.

## Next action

Owner: review the branch, playtest representative rooms with Striker, Mortar,
Bulwark, and Decoy in solo and co-op, compare the refreshed visual gallery, and
apply GitHub updates if wanted. After review, extract a fresh screenshot baseline
with `npm run capture:visual:baseline` if any visual or scene changes follow;
`docs/visual-catalogue/current/` here records development evidence, not aesthetic
approval.

## Open items

- Solo Decoy completability is designed and validated geometrically (open sentry
  in every room plus co-op reinforcements), but every room was not manually
  playtested with each chassis.
- Physical mobile controls and listen/feel still need owner hardware playtesting.
- Browser matrix, release suite, and full `verify` were not run here; see
  Verification.

## Verification

Local evidence on 2026-12-23 (working tree on `feat/50-campaign-and-horde-maps`;
Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- `npm run maps:check` — exit 0 (all campaign rooms and horde arenas valid; only
  non-blocking spawn line-of-sight warnings).
- `npm run capture:visual:baseline` — exit 0; all development scenes captured
  (`docs/visual-catalogue/current/manifest.json` complete). Chromium needed
  temporary sandbox launch flags `--no-sandbox --use-gl=swiftshader
--enable-unsafe-swiftshader` and a temporary larger capture timeout because
  this sandbox's GPU process crashed at startup; both temporary edits were
  reverted, so the manifest records a dirty source tree.
- Focused Chromium e2e smoke `solo practice can launch any campaign room @smoke`
  — exit 0, run with temporary sandbox launch flags `--no-sandbox
--use-gl=swiftshader --enable-unsafe-swiftshader` in a temporary config (removed
  after the run).
- Not run: `test:coverage`, full `test:e2e`, `test:release`, other browser
  projects, and CI.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`/headless shell `156.0.8078.4`. See `docs/verification.md` and
`AGENTS.md` for the durable procedure and guardrails.
