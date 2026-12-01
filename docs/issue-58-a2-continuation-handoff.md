# Issue #58 SVG art handoff — A4 review/hardening

Updated: 2026-12-01

Format: progressive disclosure. Current state and next decision come first; historical evidence stays in the linked sources. Do not use this file as a task queue.

## Current state / next decision

- Branch `feature/58-a4-svg-effects`, committed head
  `bd0828c94a225d1044fb8f6e692f2281fa3c15a0`, based on `main@99d2913`.
- PR [#66](https://github.com/ratatwiskr/toybox-tanks/pull/66) was open,
  mergeable/clean, with no reviews or comments at the last GitHub read. CI on
  that exact head: `verify` and `artifact` success; `release`, `deploy-pages`,
  and `pages-smoke` skipped. Recheck live GitHub before any repository action;
  CI green applies only to `bd0828c`.
- Owner reported playtesting successful. Visual approval remains owner-owned;
  formal visual regression is deferred (ADR 0001).
- Working tree has two **uncommitted** hardening files that are not in PR #66
  and are not covered by its CI: `src/render/svg-loader.ts` and
  `tests/unit/svg-loader.test.ts`.
- **Decision needed:** keep the hardening and produce a new verified head, or
  restore those two files to `bd0828c` and treat PR #66 as the candidate for
  squash merge. Do not commit or make GitHub writes unless explicitly asked.

## Authority and constraints

Read in this order: `AGENTS.md`, live [issue #58](https://github.com/ratatwiskr/toybox-tanks/issues/58), live [issue #49](https://github.com/ratatwiskr/toybox-tanks/issues/49), `docs/progress.md`, `docs/verification.md`, `docs/development-workflow.md`, ADR 0001/0002/0004/0005, then this file.

Hard constraints for the active work:

- No gameplay changes: simulation, collision radii, muzzle geometry, timing,
  input, progression, co-op rules, and world state stay untouched.
- Keep hosted and single-file offline releases working; no runtime fetch,
  external resources, dependency changes, CI/guardrail changes, or test weakening.
- No commit, push, PR, comment, label, merge, or other GitHub write without
  explicit authorization.
- Mark unverified claims clearly; do not invent measurements. Automated WebKit
  is not physical Safari/iOS; synthetic gamepads are not hardware verification.
- Preserve untracked `reference/26-11-*` owner directories. Do not overwrite
  `docs/handoff.md`, `docs/session-handoff.md`, or
  `toybox-tanks-opencode-handoff.md`; do not create
  `docs/handoffs/current-issue.md` or `current-pr.md`.

## A4 committed scope

Eleven checked-in SVGs (`shell-player`, `shell-enemy`, `mine-armed`,
`mine-unarmed`, `pom`, `pom-marker`, `fx-spark`, `fx-poof`, `fx-confetti`,
`fx-jack`, `fx-explosion`) are eagerly raw-globbed, decoded, and passed to
`Renderer.setSpriteImages`. The renderer selects shell art by faction, mine art
by armed state, pom/marker art from world state, and effect art by `EffectType`,
all at `ASSET_MANIFEST.sizeTiles`, with per-asset procedural fallback. The
`effects-atlas` fixture and development catalogue were added/refreshed.

Deliberate limits: `fx-explosion` is preloaded and decode-tested but not drawn
because there is no `explosion` `EffectType`; `decal-scorch` has no asset or
world state. Do not add either without a separate assignment. Full evidence is
in the live PR body and `docs/progress.md`.

## Review hardening in working tree

- `src/render/svg-loader.ts`: `validateSvg` also rejects unquoted external
  `href`/`xlink:href`, external CSS `url(...)`, and any `@import`; local `#`
  references remain allowed.
- `tests/unit/svg-loader.test.ts`: adds local-reference and external CSS
  `url()`/`@import` cases.
- No GitHub write was made. The diff is uncommitted.

Checks run after the hardening:

| Command                                              | Result                                                         |
| ---------------------------------------------------- | -------------------------------------------------------------- |
| `npm run test:unit -- tests/unit/svg-loader.test.ts` | exit 0; 13 tests                                               |
| `npm run verify:fast`                                | exit 0; 43 files / 395 tests                                   |
| `npm run build`                                      | exit 0; hosted and context builds                              |
| `npm run build:single`                               | exit 0; `dist-single/index.html` 5,007.16 kB, gzip 3,587.61 kB |
| `npm run format:check`                               | exit 0 after rewriting this handoff                            |

Not run after the hardening: full `npm run verify`, E2E/release suites, visual
compare/capture, and Chromium/WebKit/Firefox browser smoke suites. The
branch-vs-`main` single-file size delta and dense-scene frame-sampler A/B were
**not measured**. Prior committed-head results are in `docs/progress.md`.

## Findings and limits

- Confirmed and fixed: validator accepted external CSS `url()`, `@import`, and
  unquoted external `href`.
- Confirmed, not fixed: `docs/progress.md:87` still says “No CI run has occurred
  for the uncommitted A4 work”; correct it if current-state docs are updated.
- Confirmed deliberate: `fx-explosion` and `decal-scorch` gaps; see above.
- Confirmed low risk: all 22 checked-in SVGs have `width`, `height`, and
  `viewBox`; no `shadowBlur` or canvas `filter` in the renderer.
- Suspected, **not measured**: decoded SVG images are drawn directly with
  `drawImage`; no offscreen pre-rasterization. Do not claim a performance result
  or add pre-rasterization without a frame-sampler comparison.
- New tests are meaningful: renderer tests assert world snapshots, faction and
  armed-state selection, positions, manifest sizes, rotations, and per-id
  fallback; the E2E test validates the real raw glob and intrinsic sizes.
- Open analysis: tone/swap-readiness and ADR recommendation from the original
  review request were not yet reported. Replacing a same-id SVG should need no
  TypeScript edit while tank layer ids remain direct root children; a future
  art-style change would affect procedural fallback consistency, the 52 visual
  scenes needing deliberate recapture, and readability. Verify before reporting.

## Historical material

Detailed A2/A3 handoff text was intentionally removed from this progressive
handoff. It remains in git at `git show bd0828c:docs/issue-58-a2-continuation-handoff.md`,
in `docs/history/issue-58-art-svgs-2026-11.md`, in ADR 0005, and in the linked
PRs. Closed/rejected proposals must not be reconstructed as cleanup.

## Suggested skills

- `handoff` — use if context fills again; update this file, keeping it thin.
- `grill-me` — use if the owner wants to decide whether validator hardening
  belongs in PR #66.
- `grill-with-docs` — use only if a durable documentation or ADR decision changes.
