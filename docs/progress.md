# Toybox Tanks — current progress

Updated: 2026-12-15

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #83 PR 4 (Striker & Mortar) slice 01, foundation and shared blast refactor, is
implemented locally on `feature/83-pr4-add-striker-and-mortar-player-vehicles` at
`47dc2f3` (commits `ac7918d`, `1b49cc9`, `47dc2f3`, `Refs #83`). It adds chassis/loadout
plumbing, stable mine ownership and pom ids, one `explodeBlast` path, and a golden
Striker+Striker replay gate; no player-visible rule changes. Full plan and per-slice
evidence are in `docs/plans/pr4-striker-mortar/`. No PR was opened and no CI state was
checked in this session.

## Feature summary

PR #90 (`cd68583`) keeps paused sessions while browsing rooms; PR #80 (`a05379c`) adds
the touch-control layout; PR #86 (`0d0f00c`) adds the PR 1 explosion SVGs. The temporary
PR 2 playtest room/mode was superseded by this default-rollout work. All manifest-listed
SVG art is merged and checked in. The renderer draws each through the manifest with
independent procedural fallback. Decals are capped at 48 and reset with the world.
`fx-explosion` remains deliberately unused. `drawPickupGlow()` is exported and covered,
but no world entity consumes it.

## Open items

- PR 4 slices 02–05 remain unimplemented locally; no PR 4 PR/issue text was prepared.
- Physical device/controller checks remain separate. Automated touch/gamepad coverage is
  not hardware verification.
- Formal visual regression remains deferred (ADR 0001).

## Verification

On 2026-12-15, commit `1b49cc9` (working tree clean afterward), Node/npm per Volta:

- `npm run verify:fast`: exit 0 (format, lint, typecheck, 50 files / 445 unit tests).
- `npx vitest run` focused PR 4 foundation suite: exit 0 (12 files / 156 tests).
- Golden replay was captured before refactor on base `471ca17` and passed again after
  refactor; rooms 1/5/9/19, 20s scripted inputs, no mine key.
- Full `verify`, browser e2e, visual capture, and release builds NOT RUN in this slice.
  No visual-catalogue update because no visible Striker change was introduced.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
