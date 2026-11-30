# Toybox Tanks — current progress

Updated: 2026-11-30

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub. The snapshot below is
a convenience, not permission to infer merge state.

## Active work

Issue #58 A4 (shell, mine, pom, and effect SVG art) is implemented and
**committed locally** on `feature/58-a4-svg-effects`, based on `main` at
`99d2913c4ebc5e700e9fc0680343c8f8eb7749df` (the A3 squash merge). The owner
reported playtesting successful. The branch has not been pushed and has no PR,
comment, label, merge, deploy, or other GitHub write; CI on the eventual pushed
head remains open. Use `git rev-parse HEAD` for the exact local A4 commit SHA.

A3 merged as PR [#65](https://github.com/ratatwiskr/toybox-tanks/pull/65) at
`99d2913`; PR [#64](https://github.com/ratatwiskr/toybox-tanks/pull/64) was the A2
merge, and PR [#63](https://github.com/ratatwiskr/toybox-tanks/pull/63) is closed
without merging. The owner reported A3 playtesting successful. Detailed A1–A3
evidence is archived in
[`docs/history/issue-58-art-svgs-2026-11.md`](history/issue-58-art-svgs-2026-11.md).

The A2 and earlier merged-work evidence also lives on GitHub and in
`docs/history/`. The former PR #47 progress snapshot is archived in
`docs/history/enemy-variety-2026-11.md`.

## Feature summary

Eleven checked-in SVGs now supply A4 art: `shell-player`, `shell-enemy`,
`mine-armed`, `mine-unarmed`, `pom`, `pom-marker`, `fx-spark`, `fx-poof`,
`fx-confetti`, `fx-jack`, and `fx-explosion`. `src/main.ts` preloads those ids with
the existing raw glob and passes decoded single images through the new
`Renderer.setSpriteImages`. The renderer selects shell art by faction, mine art by
armed state, pom/marker art from world state, and effect art by `EffectType`; all
draw at `ASSET_MANIFEST.sizeTiles` and keep their existing transforms. Procedural
drawing remains the fallback for each id independently and still produces one
aggregated warning when a batch fails.

Shell rotation, bounce rings, mine arming pulses/rings, pom lift and marker alpha,
effect alpha and seed rotation, simulation state, collision radii, muzzle geometry,
timing, gameplay, and overlays are unchanged. There is no runtime fetch, external
resource, user-input SVG loading, or new dependency.

Two deliberate limits: `fx-explosion` is preloaded and decode-tested but not drawn,
because the world has no `explosion` effect variant; adding one would change the
presentation/state contract outside this slice. `decal-scorch` remains an optional
manifest id with no checked-in asset and no renderer use, because the world has no
scorch state. Neither gap weakens the per-asset procedural fallback.

## Verification

Recorded on the current A4 working tree before the final documentation-only edits;
the source tree did not change afterward. The diff contains `src/main.ts`,
`src/render/asset-manifest.ts`, `src/render/renderer.ts`, `src/visual-scenes.ts`,
the eleven new SVGs, renderer/loader/E2E/visual-fixture tests, and the refreshed
development catalogue. Pre-existing untracked `reference/26-11-*` directories were
left untouched. Node `24.22.2` and npm `11.19.1` came from the pinned toolchain;
raw browser commands used
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`.

| Command                                                                                                           | Result                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/svg-loader.test.ts tests/unit/visual-scenes.test.ts` | passed: 62 tests                                                                                                                             |
| Python `xml.etree.ElementTree` parse of the eleven SVGs                                                           | passed: all eleven parsed                                                                                                                    |
| `npm run verify:fast` (first attempt)                                                                             | exit 2: `RecordingContext.translate` fixture signature did not accept the renderer's two arguments; fixed in the test stub, no test weakened |
| `npm run verify:fast` (final source tree)                                                                         | exit 0: format, lint, typecheck, 43 files / 394 unit tests                                                                                   |
| `npm run test:visual:compare` before refresh                                                                      | exit 1: 9 failed / 43 passed; coverage change plus eight expected image differences; checkpoint was not overwritten                          |
| `npm run test:visual:report`                                                                                      | served the candidate report on loopback port 9323; stopped after 12s (exit 124)                                                              |
| `npm run capture:visual:baseline`                                                                                 | exit 0; development catalogue refreshed; generated `index.html` and `manifest.json` normalized with Prettier                                 |
| `npm run test:visual:compare` after refresh                                                                       | exit 0: 52 passed                                                                                                                            |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`                                            | exit 0: coverage, 34 Chromium E2E, 1 visual candidate, 7 release tests                                                                       |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=chromium`               | exit 0: 3 hosted release smoke tests                                                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=webkit`                 | exit 0: 3 hosted release smoke tests                                                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=firefox`                | exit 0: 3 hosted release smoke tests                                                                                                         |

Coverage from the full gate: 89.81% statements, 82.79% branches, 95.37% functions,
90.71% lines. The full `verify` and browser suites ran before the documentation
edits in this file and the handoff/history notes. Those edits are documentation
only; `npm run format:check` and `npm run verify:fast` were rerun afterward on the
exact final working tree and passed. No CI run has occurred for the uncommitted A4
work.

## Visual evidence and limitations

The development gallery is `docs/visual-catalogue/current/index.html`. One scene
ID was added: `effects-atlas`, a frozen four-kind effect view using the shared
registry and production renderer. The pre-refresh comparison failed the coverage
contract for that new scene and showed image changes in `ui-active-shot`,
`combat-feedback`, `mines-armed`, `lobber-pom`, and three `shell-head-on-*`
scenes. After the deliberate refresh, all 52 comparisons passed. The
implementation model cannot inspect images, so the refreshed catalogue remains
candidate evidence only. The owner reported playtesting successful; formal
visual approval of the gallery remains owner-owned. Automated captures do not
prove aesthetics and are not a formal visual regression approval.

Automated WebKit is not physical Safari/iOS verification, and synthetic
gamepads are not hardware verification. Firefox passed in this session; if a
sandbox launch denial recurs, report it as a blocker rather than weakening the
sandbox.

## Open items

- Owner: push `feature/58-a4-svg-effects` and open one PR into `main`; CI must run
  on the exact pushed head SHA. The proposed PR body is in the git-ignored
  `.tmp/github/issue-58-a4-pr.md`.
- Owner: review the `effects-atlas` and A4-affected candidate captures for formal
  visual approval. Playtesting already passed.
- Formal visual regression remains deferred (ADR 0001); local visual approval is
  still owner-owned.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for
the durable procedure and guardrails.
