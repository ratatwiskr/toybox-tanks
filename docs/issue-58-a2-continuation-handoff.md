# Issue #58 A2 continuation handoff

Prepared: 2026-11-30  
Status: historical A2/A3 continuation note; A2 and A3 are merged. A4 is locally committed, owner-playtested, and awaiting push/PR.  
Purpose: preserve the A2 handoff and its A3 continuation, then point to current state without treating this document as a task queue.

A4 current state (2026-11-30): `feature/58-a4-svg-effects` contains the shell,
mine, pom, and effect SVG slice based on `main` at `99d2913`. The work is
committed locally (see “A4 local handoff” below); the owner reported playtesting
successful. It has not been pushed and has no PR, CI run, or GitHub write. See
`docs/progress.md` for current evidence and limitations.

Historical A3 continuation: A2 merged as PR #64 at `cdbc984`; A3 merged as PR
#65 at `99d2913` with `verify` green on head `f8febf3`. The owner reported
playtesting successful. See “A3 local handoff” below for the pre-merge snapshot.
Live GitHub state remains the merge authority; never infer it from a branch name
or this document.

## Read first

Use these as authority, in this order:

1. `AGENTS.md` — durable product, architecture, documentation, and guardrail rules.
2. https://github.com/ratatwiskr/toybox-tanks/issues/58 — slice bodies, asset contract, done criteria.
3. https://github.com/ratatwiskr/toybox-tanks/issues/49 — roadmap owner decisions; note its “no ADRs / no progress logs” policy is explicitly overridden for the ADR described below.
4. `docs/adr/0002-destructible-cork.md` — current cork gameplay and presentation decision.
5. `docs/adr/0004-asset-integration-approach.md` — asset adapter decisions.
6. `docs/verification.md` and `docs/development-workflow.md` — verification and visual evidence procedure.
7. Live GitHub PR/issue state and CI on exact head SHAs; `docs/progress.md` records current local state and is not merge-state authority.

Do not overwrite `docs/handoff.md`, `docs/session-handoff.md`, or `toybox-tanks-opencode-handoff.md`. Do not create `docs/handoffs/current-issue.md` or `current-pr.md`.

## Historical repository state (A2 planning session)

Verified at the end of the planning session; the SHA and push notes below are
frozen evidence, not current state. See `docs/progress.md` and live GitHub:

- Branch: `feature/58-a2-svg-art`.
- Branch head and remote ref: `a40b4dfc3ccb847cbd7e4d05e6ee2425bc379844` (“Draw walls from SVG art for #58 A2”).
- `origin/main`: `b2bdd8d23fb30b9a4e7a7d5d57d067fc8d398fc2` (“Add SVG manifest, loader, and validator for #58 A1”).
- Local `main`: stale at `c8322ee`; do not infer merge state from it.
- A2 branch has **no PR** and **no check runs**.
- A1 was pushed directly to `origin/main`, not via a PR. Its check runs are green. Do not rewrite history to recreate an A1 PR; note the process discrepancy in the A2 PR description.
- PR #63 (`spike/58-s3-svg-build`) was the throwaway S3 evidence branch. S3 was answered in issue #58; the PR is now closed without merging.
- PR #61 is unrelated open work; do not touch.
- A2 implementation work was committed locally on top of `a40b4df...`; the exact
  commit is recorded in “A2 local commit” below. It has not been pushed.
- Untracked owner work remains in three `reference/` directories:
  - `reference/26-11-18_claude/`
  - `reference/26-11-18_px_gemini/`
  - `reference/26-11-21_current_state/`

  These are user work and must stay out of commits and PRs.

## Implemented in this session

- Created `docs/adr/0005-svg-art-for-walls-and-cork.md` and linked it from ADR 0002.
  Updated `AGENTS.md` so its durable rule follows ADR 0005 instead of the old
  procedural-only cork instruction.
- Added `cork-3.svg`, `cork-2.svg`, and `cork-1.svg` (128 × 128) derived from the
  existing procedural/pack cork palette and damage cues.
- Renderer now tiles the wall SVG at manifest size across rectangular wall
  bounds, selects cork images by `hitsRemaining`, and keeps the procedural
  drawing for any stage without an image. Rendering remains read-only.
- `src/main.ts` preloads `wall`, `cork-3`, `cork-2`, and `cork-1` through the raw
  glob, preserves one failure warning, and supplies each loaded cork image.
- Extended renderer, svg-loader manifest, and real-glob E2E tests. No simulation,
  collision, timing, progression, guardrail, CI, dependency, lockfile, or formal
  visual-reference changes were made.
- After owner feedback that cork was short vertically, remapped all three cork
  SVGs to the procedural tile footprint: face `x/y 3.2`, `121.6 × 118.4` in the
  128-unit viewBox (about `38 × 37` in a 40-unit tile), shadow `6.4, 16`,
  `118.4 × 118.4`, scaled strokes, and damage/chip paths converted from the
  renderer's normalized coordinates. Added a loader test that locks the face
  footprint. ADR 0005 records this presentation contract.

## Local verification evidence

All commands ran from the repository root with `HEAD a40b4df...` plus the A2
changes before the local commit. No installs were performed.

| Command                                                                                                                    | Result                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/visual-scenes.test.ts tests/unit/svg-loader.test.ts`          | exit 0; 3 files, 47 tests (48 after the cork-footprint test)                                |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:e2e -- tests/e2e/svg-loader.spec.ts`                   | exit 0; 4 tests                                                                             |
| `npm run verify:fast`                                                                                                      | exit 0; format, lint, typecheck, 43 files / 379 tests                                       |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`                                                     | exit 0; coverage 89.81/82.79/95.37/90.71, E2E 32, visual candidates 1, release 7            |
| `npm run test:visual:compare` (before refresh)                                                                             | exit 1; 24 failed / 27 passed, expected presentation changes, checkpoint untouched          |
| `timeout 20s npm run test:visual:report`                                                                                   | exit 124 by design: report served on loopback and was stopped                               |
| `npm run capture:visual:baseline`                                                                                          | exit 0; development checkpoint replaced; gallery `docs/visual-catalogue/current/index.html` |
| `npm run test:visual:compare` (after refresh)                                                                              | exit 0; 51 passed                                                                           |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers`                                              | exit 0; 9 passed in Chromium, Firefox, and WebKit                                           |
| `npx prettier --write docs/visual-catalogue/current/index.html docs/visual-catalogue/current/manifest.json`                | exit 0; regenerated evidence files normalized                                               |
| `npm run format:check` after normalization                                                                                 | exit 0                                                                                      |
| `npm run verify:fast` after initial A2 documentation edits                                                                 | exit 0                                                                                      |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` after initial A2 documentation edits                | exit 0                                                                                      |
| `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/visual-scenes.test.ts tests/unit/svg-loader.test.ts`          | exit 0; 3 files, 48 tests after cork-footprint correction                                   |
| `npm run test:visual:compare` before second refresh                                                                        | exit 1; 23 failed / 28 passed, expected cork-footprint changes, checkpoint untouched        |
| `npm run capture:visual:baseline` after second refresh                                                                     | exit 0; development checkpoint replaced                                                     |
| `npx prettier --write docs/visual-catalogue/current/index.html docs/visual-catalogue/current/manifest.json`                | exit 0; regenerated evidence files normalized again                                         |
| `npm run test:visual:compare` after second refresh                                                                         | exit 0; 51 passed                                                                           |
| `npm run verify:fast` after all edits including cork-footprint correction                                                  | exit 0; 43 files / 380 tests                                                                |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` after all edits including cork-footprint correction | exit 0                                                                                      |

Changed development-catalogue scenes: `ui-completed`, `body-wall-slide`,
`cork-atlas`, `cork-isolated`, `cork-adjacent`, `cork-reversed`,
`cork-aim-blocked`, `cork-aim-reflected`, and these campaign starts:
`the-courtyard`, `cork-keep`, `crossfire-alley`, `pillars-of-salt`,
`choke-point`, `cork-sieve`, `the-fortress`, `spiral`, `double-bunker`,
`the-labyrinth`, `the-gauntlet`, `ring-of-fire`, `roaming-patrol`,
`corner-shark`, `confetti-cannons`, `prank-alley`. `wall-art` and
`cork-aim-cleared` did not change because their art is tile-sized or absent.
Other scenes were unchanged by the final comparison. The second refresh after
the cork-footprint correction changed the same cork-bearing scenes listed above
(`ui-completed`, the five dedicated cork scenes, and the 16 cork-containing
campaign starts); `wall-art` and `cork-aim-cleared` remained unchanged.

Limitations: the implementing model could not inspect images, but the owner
reported that the corrected cork is fine from screenshots and playtesting on
2026-11-30. The first cork SVGs did not cover the previous vertical space; the
second pass remapped geometry from the procedural renderer. The previously
approved wall art was not redesigned; only the synthetic tall-wall evidence was
retile-corrected. The refreshed catalogue is development evidence, not a formal
regression baseline. CI has not run on the local commit, and no push, PR, or
GitHub write was made. Local Firefox was not blocked in this run; automated
WebKit is still not device verification.

## Owner decisions made in this session

- A2 wall art is **visually approved** as of 2026-11-30.
- The corrected cork art is **approved** as of 2026-11-30 from screenshots and playtesting.
- Cork is explicitly included in A2. This is the owner agreement required by issue #58 and is enough to supersede the procedural-only presentation decision in ADR 0002.
- The vertically stretched wall in `docs/visual-catalogue/current/body-wall-slide.*.png` is **not an actual gameplay bug**. The owner confirmed gameplay looks correct.
- A **new ADR** must be created rather than editing ADR 0002 in place. Link the new ADR from ADR 0002. This explicitly overrides the roadmap’s “no ADRs for #49 work” documentation policy for this one decision.

## Revised ADR task — completed

Create a new ADR, recommended path `docs/adr/0005-svg-art-for-walls-and-cork.md`.

It should:

- Be marked Accepted with date 2026-11-30.
- Cover the #58 A2 presentation decision: wall SVG art and cork SVG damage states.
- State that only ADR 0002’s **presentation decision** is superseded; all gameplay contracts in ADR 0002 remain unchanged.
- Record that `cork-3`, `cork-2`, and `cork-1` correspond to 3, 2, and 1 hits remaining, and that destroyed/zero-hit cork remains absent with no shadow.
- Preserve the invariants: no gameplay/collision/timing change, procedural fallback per asset, no runtime fetch, no external resources, single-file release still works offline.
- Record owner visual approval for wall art on 2026-11-30 and cork approval after the footprint correction, from screenshots and playtesting.
- Reference issue #58 and ADR 0002 instead of duplicating their full contracts.

Then edit `docs/adr/0002-destructible-cork.md` to add a short pointer in its status/presentation section:

- ADR 0005 supersedes the procedural-only presentation decision for #58 A2.
- The gameplay contract in ADR 0002 stays in force.

Do not silently change ADR 0002’s gameplay contract.

## Wall capture finding and adjustment — completed

Evidence gathered from code, not from model image inspection:

- `src/visual-motion-scenes.ts` creates `body-wall-slide` as one `40 × 160` synthetic wall.
- Real map walls are `40 × 40` cells from `src/sim/world.ts`.
- Current A2 `drawWall` scales the SVG to `wall.w × wall.h`, so it stretches that unusual fixture wall.
- The old procedural helper ignored `wall.w`/`wall.h` and always drew one tile-sized face, which is why this capture changed.
- The detail crop dimensions are proportional to the logical crop; the screenshot pipeline is not the cause.

Recommended A2 adjustment:

1. Draw the wall SVG at manifest size (`ASSET_MANIFEST.wall.sizeTiles * CONFIG.tile`) and tile it across rectangular wall bounds.
2. Keep the procedural fallback unchanged.
3. Update `tests/unit/renderer.test.ts` for tiled draws and unchanged world state.
4. Recapture the catalogue; `body-wall-slide.*` should be the main visible change.

This is evidence fidelity and contract alignment, not a gameplay change.

## A2 implementation plan — completed

After the ADR and wall adjustment:

1. Add `src/assets/svg/cork-3.svg`, `cork-2.svg`, `cork-1.svg`.
   - Square `128 × 128` viewBox.
   - Derive from the current procedural cork look/palette so the approved presentation stays coherent.
   - Keep intact grain, cracked, and heavily cracked/chipped damage cues visually distinct.
2. Extend the renderer with cork images selected by `hitsRemaining`:
   - `>= 3` → `cork-3`
   - `2` → `cork-2`
   - `1` → `cork-1`
   - any missing/failed asset → current procedural cork drawing.
3. Extend `preloadSvgArtwork()` in `src/main.ts` to preload `wall`, `cork-3`, `cork-2`, `cork-1`; keep the existing single warning for failed ids.
4. Add unit coverage for each damage stage, fallback, and no world mutation.
5. Reuse existing visual scenes `cork-atlas`, `cork-isolated`, `cork-adjacent`, `cork-reversed`, and the aim scenes. Do not invent unrelated fixtures.
6. Refresh `docs/visual-catalogue/current/` only after comparing first and preserving any uncommitted owner captures.

## Verification to record — recorded above

The commands were run in this order; `capture:visual:baseline` was inserted
between the first and final comparisons. Evidence, exit codes, environment,
artifacts, and limitations are in the table above:

```sh
npm run test:unit -- tests/unit/renderer.test.ts tests/unit/visual-scenes.test.ts tests/unit/svg-loader.test.ts
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:e2e -- tests/e2e/svg-loader.spec.ts
npm run verify:fast
npm run verify
npm run test:visual:compare
npm run test:visual:report
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers
```

`npm run test:visual:report` serves a report and must be stopped; it is not a pass/fail gate. `npm run capture:visual:baseline` may be used to replace the development checkpoint after comparison, but a capture alone is not aesthetic approval. The owner approved the corrected cork from the refreshed screenshots and playtesting. Local Firefox may be blocked by nono; report that as BLOCKED, not passed.

## A2 PR

A local commit was authorized and made; no push, PR, or GitHub write was
authorized. The owner approved both wall and corrected cork art. Next, push
`feature/58-a2-svg-art` and open one PR into `main`; CI must then run on the new
exact head SHA. The description must include:

- Wall SVG, wall tiling adjustment, and cork SVG damage states.
- Deliberate behavior changes: only presentation; collision, damage, timing, and progression unchanged.
- The new ADR and the link from ADR 0002.
- Commands run, results, artifacts, and limitations.
- Added/changed visual scene IDs, owner approval of wall and corrected cork art, and that the catalogue remains development evidence rather than a formal reference.
- A1 direct-push process discrepancy and the still-open S3 PR #63 recommendation.

GitHub writes cannot be made unauthenticated here. Proposed text was prepared in
git-ignored files, with no write attempted:

- `.tmp/github/issue-58-a2-pr.md` — exact proposed A2 PR body.
- `.tmp/github/pr-63-close.md` — proposed close-without-merge comment for PR #63.

Both remain uncommitted owner-facing drafts, not applied changes.

## A2 local commit

- Message: `Finish SVG wall and cork art for #58 A2`.
- Parent: `a40b4dfc3ccb847cbd7e4d05e6ee2425bc379844`.
- SHA: this local A2 commit; the exact value is `git rev-parse HEAD`.
- Scope: all A2 code, tests, ADRs, `AGENTS.md`, this handoff, cork SVGs, and
  development-catalogue evidence. Untracked `reference/` owner work and
  `.tmp/github/` drafts are excluded.
- No push, tag, branch change, PR, or GitHub write was made.

## After A2

Continue in issue #58 order, one PR per slice from clean `main`:

- **A3 tanks**: seven tank SVGs with direct-child `turret` and optional `windup-key` groups; hull by body heading, turret by aim heading, key winding effect; preserve HP pips, charge ring, invulnerability flicker, OUT marker, P1/P2 labels, muzzle/collision geometry.
- **A4 remaining art**: shells, mines (`mine-armed`/`mine-unarmed` only), poms, effects, optional scorch decal; keep all effect timing and gameplay logic unchanged.

Do not start A3 before A2 is accepted. Do not implement backlog or asset-plan items beyond #58. Do not change simulation, guardrails, CI, dependencies, lockfiles, or formal visual references without explicit approval.

## A4 local handoff (current, locally committed)

A3 was merged to `main` as PR #65 at
`99d2913c4ebc5e700e9fc0680343c8f8eb7749df`. A4 was implemented from that base
on `feature/58-a4-svg-effects` and committed locally with the message
`Add SVG art for shells, mines, poms, and effects (#58 A4)`. The branch is not
pushed; use `git rev-parse HEAD` for its exact local SHA. No PR, CI run, comment,
label, merge, deploy, or other GitHub write has been made.

Scope: eleven checked-in SVGs (`shell-player`, `shell-enemy`, `mine-armed`,
`mine-unarmed`, `pom`, `pom-marker`, `fx-spark`, `fx-poof`, `fx-confetti`,
`fx-jack`, `fx-explosion`), `Renderer.setSpriteImages` with per-id draw branches
and procedural fallback, preloading in `src/main.ts`, the `effects-atlas` visual
fixture, renderer/loader/E2E/visual-fixture tests, the refreshed development
catalogue, and current-state/history documentation updates. Untracked
`reference/26-11-*` owner work and git-ignored `.tmp/github/` drafts are
excluded. Simulation, collision radii, muzzle geometry, timing, gameplay,
overlays, effect timing, guardrails, CI, dependencies, lockfiles, and formal
visual references are unchanged.

Verification recorded before the local commit (no source changed afterward):

- Focused unit tests (`renderer`, `svg-loader`, `visual-scenes`) — 62 passed.
- `xml.etree.ElementTree` parse of all eleven SVGs — passed.
- `npm run verify:fast` — exit 0: format, lint, typecheck, 43 files / 394 unit tests. An earlier attempt failed on a test stub's `translate` signature; the stub was fixed without weakening a test.
- `npm run test:visual:compare` before refresh — exit 1: 9 failed / 43 passed (new-scene coverage plus eight expected image differences); checkpoint not overwritten.
- `npm run capture:visual:baseline`, Prettier normalization of generated files, then `npm run test:visual:compare` — exit 0: 52 passed.
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` — exit 0: coverage 89.81% statements / 82.79% branches / 95.37% functions / 90.71% lines; 34 Chromium E2E, 1 visual candidate, 7 release tests.
- Browser suites sequentially with the same browser path override: Chromium, WebKit, and Firefox each passed 3 hosted release smoke tests.
- After final docs-only edits: `npm run format:check` and `npm run verify:fast` passed.

The owner reported playtesting successful on 2026-11-30. One scene ID was added:
`effects-atlas`. Eight existing scenes changed (shells, mines, poms, effects).
The catalogue is development evidence, not a formal visual regression baseline;
the implementing model could not inspect the images itself.

Deliberate limits: `fx-explosion` is preloaded and decode-tested but not drawn
because the world has no `explosion` effect variant; `decal-scorch` stays an
optional manifest id with no asset and no renderer use because there is no
scorch state. Adding either to the world contract is outside this slice.

Ready state: push `feature/58-a4-svg-effects`, open one PR into `main`, and let
CI run on the exact pushed head SHA. The proposed PR body is in the git-ignored
file `.tmp/github/issue-58-a4-pr.md` for the owner to apply. Formal visual
regression remains deferred (ADR 0001).

## A3 local handoff (historical, superseded by PR #65)

A2 was merged to `main` as PR #64 at
`cdbc984406d084c3346b97e3031be5f8b16488e2`. A3 was implemented from that base
on `feature/58-a3-svg-tanks` and locally committed with the message
`Add layered SVG tank art for #58 A3`. That local head was later pushed as PR
#65 head `f8febf383107ecec7dc1a046a2448dfb7b1b7ad0` and squash-merged at
`99d2913c4ebc5e700e9fc0680343c8f8eb7749df`. The text below records the
pre-merge working tree, not current branch state.

Scope: seven checked-in tank SVGs, split hull/turret/key renderer support,
preloading in `src/main.ts`, renderer/loader/E2E tests, refreshed development
catalogue, and the current-state/history/verification documentation updates.
Untracked `reference/26-11-*` owner work and git-ignored `.tmp/github/` drafts
are excluded. Simulation, collision, muzzle geometry, timing, gameplay,
guardrails, CI, dependencies, lockfiles, and formal visual references are
unchanged.

Verification recorded before the local commit (no source changed afterward):

- `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/svg-loader.test.ts` — 45 passed.
- `npm run test:visual:compare` before refresh — exit 1, 48 failed / 3 passed, all expected image differences; checkpoint not overwritten.
- `npm run capture:visual:baseline`, Prettier normalization of generated files, then `npm run test:visual:compare` — exit 0, 51 passed.
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify` — exit 0: 386 unit tests, 33 Chromium E2E, 1 visual candidate, 7 release tests.
- Browser suites sequentially with the same browser path override: Chromium, WebKit, and Firefox each passed 3 hosted release smoke tests.
- After final docs-only edits: `npm run format:check` and `npm run verify:fast` passed.

The owner reported playtesting successful on 2026-11-30. No scene ID was added;
48 of 50 scene captures changed, while `ui-level-select` and
`touch-portrait-paused` were unchanged. The catalogue remains development
evidence, not a formal visual regression baseline. The implementing model could
not inspect the images itself.

Historical ready state: push `feature/58-a3-svg-tanks`, open one PR into `main`,
and let CI run on the exact pushed head SHA. The owner completed those steps as
PR #65; PR #63 was closed without merging. The proposed A3 PR body remains in
the git-ignored file `.tmp/github/issue-58-a3-pr.md` as historical evidence.

## Suggested skills

- `grill-with-docs` — was used to align ADR 0005 with the existing domain language and ADR 0002 contract.
- `handoff` — use again if context fills before A2 is delivered; update this file rather than creating a generic current-state dump.
