# Toybox Tanks — current progress

Updated: 2026-12-10

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub. The snapshot below is
a convenience, not permission to infer merge state.

## Active work

Issue #81 / PR [#82](https://github.com/ratatwiskr/toybox-tanks/pull/82)
(`feat/81-svg-tanks-decals-fx`, head `01dcdb9`, base `main` `8caac90`) upgrades
the `+X` tank art, adds a cracked Bruiser, floor decals, armed-mine and
muzzle/ricochet/pickup-glow SVGs, and wires deterministic decals plus directional
effects through the simulation and renderer. It is not merged; query the PR for
current state.

The cloud implementation left the renderer and e2e expectations stale. Local
follow-up (committed on the branch from `59c23c9`) updates those tests, extends the
development catalogue with `decal-atlas` and `bruiser-cracked` scenes plus the two
new effect kinds, and refreshes the development checkpoint. It does not change
gameplay, map data, or dependencies.

## Feature summary

All manifest-listed SVG art is merged and checked in: tanks (including the cracked
Bruiser), wall, three cork stages, two shells, two mines plus `tile-mine-armed`,
pom and marker, decals, and seven effects. The renderer draws each through the
manifest with independent procedural fallback. Decals are capped at 48 and reset
with the world. `fx-explosion` remains deliberately unused. `drawPickupGlow()` is
exported and covered, but no world entity consumes it because the game has no
pickup state; its SVG is not visible in normal play.

## Open items

- Owner: review the refreshed `docs/visual-catalogue/current/index.html`, including
  `enemy-kinds`, `bruiser-cracked`, `effects-atlas`, `decal-atlas`, and
  `mines-armed`. This records development state, not aesthetic approval.
- The PR note asks for a real-browser check on "oak, felt, grid, and checker
  tabletop themes". Those themes do not exist in this repository; the only floor
  is `wood-warm`. Captures were generated in real headless Chromium against the
  actual game, but appearance was not visually inspected by the implementing
  model, so contrast/key-spin aesthetics stay owner-review work.
- Local commit `59c23c9` still needs to be pushed to PR #82; GitHub writes are
  unavailable in the sandbox.
- Formal visual regression remains deferred (ADR 0001).

## Verification

On 2026-12-10, working tree on top of `01dcdb9`, Node `24.22.2` and npm `11.19.1`,
with `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`:

- `npm run verify:fast` (twice): exit 0, 46 files / 451 unit tests, format, lint
  and typecheck clean.
- `npm run test:visual:compare` before refresh: exit 1. The committed checkpoint
  recorded `osRelease 6.8.0-151-generic` while the host now runs
  `6.8.0-155-generic`, and the registry gained `decal-atlas` and `bruiser-cracked`;
  every scene failed the environment/coverage guard before image comparison.
- `npm run capture:visual:baseline`: exit 0, 58 scenes, 6 new images, complete
  manifest with no run error.
- `npm run test:visual:compare` after refresh: exit 0, 59 passed.
- `npm run verify`: exit 0. Coverage 91.63% statements, 84.64% branches, 96.06%
  functions, 92.5% lines; Chromium E2E, visual candidates, and 14 release tests
  passed. The first full run failed only the e2e SVG-glob expectations (wind-up
  keys on all tanks, cracked tank and new sprite ids); after updating those
  assertions, the rerun passed.
- `npm run test:browsers`: exit 0; 9 hosted release smoke tests passed across
  Chromium, Firefox, and WebKit.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for
the durable procedure and guardrails.
