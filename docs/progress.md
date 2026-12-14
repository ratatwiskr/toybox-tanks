# Toybox Tanks — current progress

Updated: 2026-12-14

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #83 / PR 3 work is in progress locally on a PR 3 branch from `main` (`a3ef0d3`).
This slice applies the proven combat settings as the default gameplay ruleset and
removes the temporary PR 2 playtest-only mode/URL preset. The working tree is
uncommitted and not pushed; no GitHub CI reflects it.

## Feature summary

PR #90 (`cd68583`) keeps paused sessions while browsing rooms; PR #80 (`a05379c`) adds
the touch-control layout; PR #86 (`0d0f00c`) adds the PR 1 explosion SVGs. The temporary
PR 2 playtest room/mode was superseded by this default-rollout work. All manifest-listed
SVG art is merged and checked in. The renderer draws each through the manifest with
independent procedural fallback. Decals are capped at 48 and reset with the world.
`fx-explosion` remains deliberately unused. `drawPickupGlow()` is exported and covered,
but no world entity consumes it.

## Open items

- Commit PR 3 with `Refs #83` and hand off the PR text.
- Physical device/controller checks remain separate. Automated touch/gamepad coverage is
  not hardware verification.
- Formal visual regression remains deferred (ADR 0001).

## Verification

On 2026-12-14, local working tree on `main`-derived PR 3 branch, Node/npm per Volta:

- `npm run maps:check`: exit 0 (19 rooms checked, 0 invalid, 44 warnings).
- `npx vitest run tests/unit/config.test.ts tests/unit/world.test.ts tests/unit/combat.test.ts tests/unit/contact-matrix.test.ts tests/unit/touch-shot-limit.test.ts tests/unit/audio-events.test.ts tests/unit/smoke.test.ts tests/unit/body-heading-wiring.test.ts tests/unit/test-bridge.test.ts`: exit 0 (8 files, 59 tests).
- `npm run typecheck`: exit 0.
- `npm run lint`: exit 0.
- `npm run build:single`: exit 0.
- Full `verify` / browser e2e / release browser matrix deferred to CI.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
