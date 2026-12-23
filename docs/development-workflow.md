# Development screenshots

This is an opt-in development review workflow, not an approved or enforced
visual-regression suite. Scenes live in the shared registry
`tests/visual/catalogue-support.ts`; the checkpoint commands are defined in
`package.json`.

Contents: [Commands](#commands) · [Checkpoint rules](#checkpoint-rules) ·
[Review later changes](#review-later-changes) · [Fullscreen coverage](#fullscreen-coverage) ·
[Agent responsibilities](#agent-responsibilities)

## Commands

| Command                           | Result                                                                                                                              |
| --------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| `npm run capture:visual:baseline` | Capture all registered scenes and replace the saved development checkpoint after a complete successful run                          |
| `npm run test:visual:compare`     | Capture current actuals and compare against the checkpoint; fail on differences, missing images, coverage changes or capture errors |
| `npm run test:visual:report`      | Serve the most recent comparison report on an automatically selected loopback port                                                  |

No hand-written hashes, scene lists, manual cleanup, snapshot-update flags or
remembered ports are needed. The three commands use `TOYBOX_BROWSER_CACHE` when
set, then `PLAYWRIGHT_BROWSERS_PATH`, then
`$HOME/.cache/toybox-tanks-playwright`. Inside a sandbox launcher they inherit
its browser cache. All registered scenes use the shared registry and production
renderer. The capture command prints a clickable file URL for the saved image
gallery.

## Checkpoint rules

Run `capture:visual:baseline` to refresh the checkpoint. It stages captures under
`test-results/visual-baseline-staging/`, including a manifest and gallery. Only a
successful complete capture replaces `docs/visual-catalogue/current/`. Review
those images and their Git diff; commit the checkpoint when appropriate.
Recording images does not assert owner acceptance of their aesthetics.

A failed capture keeps the old checkpoint intact. Its partial staging gallery
and manifest remain available for diagnosis until the next capture. Successful
replacement removes obsolete owned PNGs while preserving unrelated owner files.
The wrapper restores the old directory if publication fails. A process crash can
leave a lock/recovery copy; inspect the named paths and running processes before
recovering. Do not delete an active lock. Capture and compare are serialized in
one checkout; browser suites should also run sequentially.

## Review later changes

1. Run `test:visual:compare`. It finishes with a meaningful exit code and never
   changes the saved checkpoint. Actuals and diffs are ignored output. To limit
   the run to selected scenes, set `TOYBOX_REVIEW_SCENES`:
   `TOYBOX_REVIEW_SCENES=ui-level-select,ui-tanks npm run test:visual:compare`.
   The reference-path contract still checks full scene coverage and fails when
   scenes were added or removed; that is expected, not a reason to refresh the
   checkpoint.
2. Run `test:visual:report`, even when comparison failed. Inspect
   expected/actual/diff images, capture errors, and metadata. Stop the report
   with Ctrl+C.
3. Fix unintended changes and compare again. If you deliberately want the
   current state to replace the checkpoint, run `capture:visual:baseline` again.

The report command opens an existing report; it does not recapture. If a runner
fails before producing a report, inspect its terminal error and report timestamps
rather than treating an older report as evidence of the failed attempt. New
comparison runs replace temporary comparison output; preserve diagnostics before
rerunning. Keep an existing checkpoint while reviewing against it; do not capture
first if your goal is to inspect changes relative to that checkpoint.

Exact pixel comparisons remain strict. Environment/provenance metadata and the
menu fresh-page repeat check remain diagnostic safeguards; do not loosen them to
hide differences. Both visual configs launch Chromium with
`--disable-partial-raster` because intermittent partial re-rasterization of
fractional HUD/button edges produced one-pixel differences between otherwise
identical captures. This is a deterministic rendering setting, not a tolerance,
mask, retry, or sleep; do not remove it or relax the comparison to compensate.

## Fullscreen coverage

`ui-fullscreen` captures the real Fullscreen API path through the `#fullscreenBtn`
item in the top-most title or pause menu; it does not substitute CSS-only
fullscreen, viewport resizing, or windowed captures.

Headless Chromium may deny the browser-level fullscreen request. In that case,
`capture:visual:baseline` exits with code 2 and a `FULLSCREEN_UNSUPPORTED`
message, while preserving the existing checkpoint. This is an explicit
environment limitation, not a passing capture or an automatic skip. A headed
browser environment may be needed for genuine fullscreen capture; do not weaken
the Fullscreen API assertion to make headless capture pass.

## Agent responsibilities

For assigned changes with visible effects, keep screenshot coverage current as
part of the task: new states, damage stages, effects, interactions, map
situations, orientation, and responsive/fullscreen layouts. Extend
`tests/visual/catalogue-support.ts` and the existing production-renderer and
test-bridge fixtures. Add or adjust scenes when behavior or presentation
changes. Reuse stable scene IDs, production rendering, and deterministic
test-bridge setup. Do not create unrelated artwork or infrastructure to
manufacture screenshots, and do not add a separate renderer or fake fullscreen.

When a branch contains visual-relevant changes, always remind the owner to
extract a new screenshot baseline with `npm run capture:visual:baseline` after
comparing and reviewing the result. State that reminder in the final report and
PR description.

Compare before replacing a useful checkpoint. Preserve uncommitted owner
captures. Agents may refresh this development catalogue as explicitly documented
feature evidence when the task authorizes it; they must not claim aesthetic
approval or overwrite a checkpoint merely to hide unexpected changes. List
added/changed scenes and actual capture/check results in the handoff.

## Compatibility and boundaries

Legacy script aliases still point to the three commands above. The old approval
implementation/configuration files remain inactive historical code, not part of
the procedure. Formal reference governance and any mandatory regression/CI gate
are deferred (ADR 0001). The older candidate-only `test:visual` suite is still
used by `verify`; it is not reference diffing. Installed Node runs the typed CLI
directly. The wrapper uses strict, temporary dev-server ports without reusing an
arbitrary existing server. No installations occur.

For historical local run evidence, see
`docs/history/visual-and-presentation-2026-11.md`; current state is in
`docs/progress.md`. Raw catalogue Playwright invocation still stages captures
only; use `capture:visual:baseline` for replacement.
