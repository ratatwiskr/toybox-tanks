# Issue #58 SVG art slices A1–A3 — 2026-11

> **Historical record.** Frozen 2026-11-30; not current instructions.
> Current state: [../progress.md](../progress.md) · Index: [README.md](README.md).
>
> Extracted from the former `docs/progress.md` and the issue #58 continuation
> handoff. Git history keeps the original snapshots.

Live GitHub state is the merge authority:

- A1 was pushed directly to `main` at `b2bdd8d23fb30b9a4e7a7d5d57d067fc8d398fc2`
  (no PR; do not recreate one).
- A2 merged as PR [#64](https://github.com/ratatwiskr/toybox-tanks/pull/64) at
  `cdbc984406d084c3346b97e3031be5f8b16488e2` on 2026-11-30T14:08:12Z.
- A3 merged as PR [#65](https://github.com/ratatwiskr/toybox-tanks/pull/65) at
  `99d2913c4ebc5e700e9fc0680343c8f8eb7749df` on 2026-11-30T15:18:27Z. The A3
  head was `f8febf383107ecec7dc1a046a2448dfb7b1b7ad0`; CI check runs on that
  exact SHA were `verify` success and `artifact` success, with `release`,
  `deploy-pages`, and `pages-smoke` skipped
  ([run](https://github.com/ratatwiskr/toybox-tanks/actions/runs/46446841736)).
- PR [#63](https://github.com/ratatwiskr/toybox-tanks/pull/63) was the throwaway
  S3 evidence branch. It is closed without merging.
- The owner reported A3 playtesting successful on 2026-11-30.

## A3 — tank SVG art

Seven checked-in SVGs supplied tank art: `tank-p1`, `tank-p2`, `tank-sentry`,
`tank-roamer`, `tank-bruiser`, `tank-lobber`, and `tank-prankster`. The renderer
received decoded `hull`, `turret`, and optional `windup-key` layers through
`setTankImages`. Hull was drawn at `bodyHeading(tank) + PI/2`, turret at
`tank.angle + PI/2`, and the key used `scaleX(cos(time * 22))` while winding
(player cooldown or enemy charge). HP pips, charge ring, invulnerability flicker,
OUT marker, and P1/P2 labels stayed code-drawn overlays. Each tank fell back
independently to procedural drawing when its asset was missing or invalid, using
the existing single asset warning. Simulation, collision radii, muzzle geometry,
timing, gameplay, overlays, and release behavior were unchanged; there was no
runtime fetch, external resource, user-input SVG loading, or new dependency.

Verification recorded on the A3 working tree based on `cdbc984` before its local
commit; no source changed afterward. The diff contained `src/main.ts`,
`src/render/renderer.ts`, `tests/unit/renderer.test.ts`,
`tests/unit/svg-loader.test.ts`, `tests/e2e/svg-loader.spec.ts`, the seven tank
SVGs, and the refreshed development catalogue. Pre-existing untracked
`reference/26-11-*` directories were left untouched. Node `24.22.2` and npm
`11.19.1` came from the pinned toolchain; raw browser commands used
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`.

| Command                                                                                             | Result                                                                                                       |
| --------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `npm run test:unit -- tests/unit/renderer.test.ts tests/unit/svg-loader.test.ts`                    | passed: 45 tests                                                                                             |
| Python `xml.etree.ElementTree` parse of the seven SVGs                                              | passed: all seven parsed                                                                                     |
| `npm run test:visual:compare` before refresh                                                        | exit 1: 48 failed / 3 passed; all failures were expected image differences; checkpoint was not overwritten   |
| `npm run test:visual:report`                                                                        | served the candidate report on loopback port 9323; later stopped (exit 143/SIGTERM)                          |
| `npm run capture:visual:baseline`                                                                   | exit 0; development catalogue refreshed; generated `index.html` and `manifest.json` normalized with Prettier |
| `npm run test:visual:compare` after refresh                                                         | exit 0: 51 passed                                                                                            |
| `npm run verify:fast`                                                                               | exit 0: format, lint, typecheck, 43 files / 386 unit tests                                                   |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run verify`                              | exit 0: coverage, 33 Chromium E2E, 1 visual candidate, 7 release tests                                       |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=chromium` | exit 0: 3 hosted release smoke tests                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=webkit`   | exit 0: 3 hosted release smoke tests                                                                         |
| `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright" npm run test:browsers -- --project=firefox`  | exit 0: 3 hosted release smoke tests                                                                         |

The full `verify` and browser suites ran before the final documentation-only
edits. After those edits, `npm run format:check` and `npm run verify:fast` were
rerun on the exact final working tree and passed.

Coverage from the full gate: 89.81% statements, 82.79% branches, 95.37% functions,
90.71% lines. The first `verify` attempt failed because a stale non-test Vite
server on port 5173 was reused, so `__TEST_BUILD__` was false and 20 E2E tests
could not find the test bridge. After stopping that server and the old visual
report server, a clean rerun passed; no test or guardrail was weakened.

No scene ID was added for A3. The pre-refresh comparison showed image changes in
48 of the 50 scene captures; `ui-level-select` and `touch-portrait-paused` were
unchanged. The development gallery was
`docs/visual-catalogue/current/index.html`. The implementation model could not
inspect images, so the refreshed catalogue was candidate evidence only, not
formal visual regression approval.

## A1 and A2

A1 added the typed manifest, raw-glob loader, string-level SVG validator, tank
layer splitter, isolated failure reporting, and one-warning fallback contract.
A2 drew the wall SVG and cork damage stages selected by `hitsRemaining`, kept
per-stage procedural fallback, and preserved the ADR 0002 cork gameplay
contract. ADR 0005 replaced ADR 0002's procedural-only presentation decision for
A2; A2 merged as PR #64 at `cdbc984`. Earlier detailed evidence remains in Git
and in the issue/PR history.
