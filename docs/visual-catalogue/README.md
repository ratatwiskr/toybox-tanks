# Local screenshot catalogue: capture, overwrite, review

Images under `docs/visual-catalogue/current/` document what the game rendered.
They are overwriteable development evidence, not approved visual-regression
references. No amendment of `docs/adr/0001-visual-gate-pending.md` happens here.
The capture, compare, and report commands and checkpoint rules are in
`docs/development-workflow.md`.

## Scenes

Scenes and view kinds are defined in `tests/visual/catalogue-support.ts`. The
shared registry covers application views, every campaign room's co-op starting
state, horde arena starts, and synthetic fixture scenes (cork, feedback, combat,
motion, chassis, mobile/touch, and fullscreen coverage). Scene coverage grows
with the game; inspect that file for the current list instead of relying on a
count in this document.

Every scene has full-view and arena PNGs; synthetic fixtures also have a detail
crop where useful. Labels stay in the gallery, outside gameplay. Arena crops
include overlays where normally visible. Stable map paths derive from map names,
not room indices.

Simulation time, placements, and effects remain controlled through the existing
test-only bridge and production renderer. Viewport, DPR, and browser preferences
are fixed; fonts and render frames are awaited without sleeps. Keyboard-focus
modality is established explicitly. Actual gamepads are neutralized.
Rendering/capture read-only checks, room-start invariants, and runtime-error
checks remain active.

## Output and failure behavior

`npm run capture:visual:baseline` stages captures under
`test-results/visual-baseline-staging/` and replaces
`docs/visual-catalogue/current/` only after a complete successful run. The
gallery is `docs/visual-catalogue/current/index.html`; its manifest lists
expected filenames, hashes, copied world state, and source/environment
provenance. A successful run has `finished: true` and `complete: true`. Scene or
runtime failures return a nonzero exit and leave the old checkpoint intact; a
partial staging gallery remains for diagnosis. Do not run two captures
concurrently in one checkout.

Playwright's own output cleanup applies to temporary test artifacts, not this
Git-tracked catalogue. No `git clean` is necessary.

## Git tracking

Keep the images in their generated location and review before committing:

```sh
git status --short -- docs/visual-catalogue/current/
git add -- docs/visual-catalogue/current/
git diff --cached --stat
```

Stage the matching manifest and gallery with the PNGs. An incomplete run can
show deleted/missing images because old captures are intentionally removed. Do
not commit it as a complete catalogue. Inspect deletions from scene renames or
removals deliberately. Do not track `test-results/` or `playwright-report/`.

The source fingerprint includes tracked and nonignored untracked files but
excludes this catalogue directory to avoid self-dirtying. Dirty source status is
recorded; HEAD alone does not identify a dirty capture. No volatile capture
timestamp is added. Use the same OS/browser/fonts for meaningful human
comparison.

## Approval boundary

Automated visual regression will use a separate, explicitly reviewed reference
set under `docs/visual-references/` (currently inactive). These commands never
create, replace, or delete owner-approved references. Baseline promotion,
image-diff guards, and exact-pixel stability investigation remain separate work.
Existing gameplay tests and visual approval policy are unchanged.
