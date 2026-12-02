# Issue #58 A4 SVG effects — 2026-12

> **Historical record.** Frozen 2026-12-02; not current instructions.
> Current state: [../progress.md](../progress.md) · Index: [README.md](README.md).
> Live merge authority: PR [#66](https://github.com/ratatwiskr/toybox-tanks/pull/66).

A4 (shell, mine, pom, and effect SVG art) merged as PR
[#66](https://github.com/ratatwiskr/toybox-tanks/pull/66) on 2026-12-01T11:13:17Z.
The merge commit is `1dbe9116951f535ebe08b10a4c5e7fe06bed4a92`; the PR head was
`1ecb66c4199f948d9cbd33e80546e03385dd593d`, based on `99d2913` (A3). The PR had
two commits and changed 49 files (+1602/−440), including the eleven SVGs, the
renderer and loader changes, tests, the refreshed development catalogue, and the
documentation/handoff updates.

This was the final implementation slice of issue #58. S3 was answered in an issue
comment backed by evidence branch/PR [#63](https://github.com/ratatwiskr/toybox-tanks/pull/63),
which was closed without merging. A1 was pushed directly to `main` at `b2bdd8d`,
A2 merged as PR [#64](https://github.com/ratatwiskr/toybox-tanks/pull/64) at
`cdbc984`, and A3 merged as PR [#65](https://github.com/ratatwiskr/toybox-tanks/pull/65)
at `99d2913`. At the time of this record, issue #58 remained open only for owner
visual approval and closure.

## What shipped

- Eleven checked-in SVGs supplied `shell-player`, `shell-enemy`, `mine-armed`,
  `mine-unarmed`, `pom`, `pom-marker`, `fx-spark`, `fx-poof`, `fx-confetti`,
  `fx-jack`, and `fx-explosion`.
- `src/main.ts` preloaded those ids through the existing eager raw glob and passed
  decoded single images to `Renderer.setSpriteImages`.
- The renderer selected shell art by faction, mine art by armed state, pom/marker
  art from world state, and effect art by `EffectType`, all at
  `ASSET_MANIFEST.sizeTiles` with existing transforms.
- Each id kept independent procedural fallback; a failed batch still produced one
  aggregated warning.
- Shell rotation, bounce rings, mine arming pulses/rings, pom lift and marker
  alpha, effect alpha and seed rotation, simulation state, collision radii, muzzle
  geometry, timing, gameplay, and overlays were unchanged.
- There was no runtime fetch, external resource, user-input SVG loading, or new
  dependency.
- The merged branch also hardened `validateSvg` to reject unquoted external
  `href`/`xlink:href`, external CSS `url(...)`, and any `@import`. Local `#`
  references stayed allowed. Unit coverage was added for those cases.

## Deliberate limits

- `fx-explosion` is preloaded and decode-tested but not drawn because the world has
  no `explosion` `EffectType`. Adding one would change the presentation/state
  contract outside A4.
- `decal-scorch` remains an optional manifest id with no checked-in asset and no
  renderer use because the world has no scorch state.

Neither gap weakens the per-asset procedural fallback.

## Verification

Recorded on the A4 working tree and after the validator hardening; the source tree
did not change after the final runs. Node `24.22.2` and npm `11.19.1` came from the
pinned toolchain. Raw browser commands used
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`.

| Command                                                                                                           | Result                                                                                                                                       |
| ----------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/svg-loader.test.ts tests/unit/visual-scenes.test.ts` | passed: 62 tests                                                                                                                             |
| `npm run test:unit -- tests/unit/svg-loader.test.ts` after hardening                                              | passed: 13 tests                                                                                                                             |
| Python `xml.etree.ElementTree` parse of the eleven SVGs                                                           | passed: all eleven parsed                                                                                                                    |
| `npm run verify:fast` (first attempt)                                                                             | exit 2: `RecordingContext.translate` fixture signature did not accept the renderer's two arguments; fixed in the test stub, no test weakened |
| `npm run verify:fast` (final source tree)                                                                         | exit 0: format, lint, typecheck, 43 files / 394 unit tests                                                                                   |
| `npm run verify:fast` after hardening                                                                             | exit 0: 43 files / 395 tests                                                                                                                 |
| `npm run build` and `npm run build:single` after hardening                                                        | exit 0; `dist-single/index.html` 5,007.16 kB, gzip 3,587.61 kB                                                                               |
| `npm run test:visual:compare` before refresh                                                                      | exit 1: 9 failed / 43 passed; new-scene coverage plus eight expected image differences; checkpoint was not overwritten                       |
| `npm run test:visual:report`                                                                                      | served the candidate report on loopback port 9323; stopped after 12 s (exit 124)                                                             |
| `npm run capture:visual:baseline`                                                                                 | exit 0; development catalogue refreshed; generated `index.html` and `manifest.json` normalized with Prettier                                 |
| `npm run test:visual:compare` after refresh                                                                       | exit 0: 52 passed                                                                                                                            |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`                                            | exit 0: coverage, 34 Chromium E2E, 1 visual candidate, 7 release tests                                                                       |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=chromium`               | exit 0: 3 hosted release smoke tests                                                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=webkit`                 | exit 0: 3 hosted release smoke tests                                                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=firefox`                | exit 0: 3 hosted release smoke tests                                                                                                         |

Coverage from the full gate: 89.81% statements, 82.79% branches, 95.37% functions,
90.71% lines. No test or guardrail was weakened.

The full `verify` and browser suites ran before the final documentation-only edits.
`npm run format:check` and `npm run verify:fast` were rerun on the exact final tree
before merge and passed.

## CI and limits

- On PR head `1ecb66c`, `verify` and `artifact` passed; `release`, `deploy-pages`,
  and `pages-smoke` were skipped.
- On merge commit `1dbe911`, `verify`, `artifact`, `deploy-pages`, and
  `pages-smoke` passed. The `release` job failed while updating a release asset
  with HTTP `Not Found`; later `main` pushes passed, so this was not an A4 code
  failure.
- The development gallery is `docs/visual-catalogue/current/index.html`. One scene
  ID was added: `effects-atlas`, a frozen four-kind effect view using the shared
  registry and production renderer. The pre-refresh comparison showed image
  changes in `ui-active-shot`, `combat-feedback`, `mines-armed`, `lobber-pom`, and
  three `shell-head-on-*` scenes. After the deliberate refresh, all 52 comparisons
  passed.
- The implementing model could not inspect images, so the refreshed catalogue
  remained candidate evidence only, not formal visual regression approval. The
  owner reported playtesting successful; formal visual approval and issue closure
  stayed owner-owned. Formal visual regression remains deferred (ADR 0001).
- Automated WebKit is not physical Safari/iOS verification, and synthetic gamepads
  are not hardware verification. Firefox passed locally in this session.
- Suspected but not measured: decoded SVG images are drawn directly with
  `drawImage`; no offscreen pre-rasterization was added or performance result
  claimed. The tone/swap-readiness analysis requested in review was not reported;
  replacing a same-id SVG still requires no TypeScript edit while tank layer ids
  remain direct root children.
