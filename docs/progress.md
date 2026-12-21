# Toybox Tanks — current progress

Updated: 2026-12-21

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #88 (UI/UX polish) is implemented on branch `feature/88-ui-ux-polish`
(local code head `373e80c`; open PR #105, remote head `334abc8` with green CI).

- Fullscreen no longer influences `compact()`: compact layout depends only on
  touch capability/toggle. Pause adds `Exit Fullscreen` while native fullscreen
  or immersive fallback is active. All app UI text is uppercase in CSS while
  DOM and accessibility labels stay readable.
- Portrait is playable without a blocking gate. Touch controls stay full-app
  around the centered 16:9 stage; a dismissible `Best in landscape` pill replaces
  the rotate overlay. One layout model is kept: no separate portrait control
  dock or grid variant. E2E covers 390×844 and 720×1280.
- `showThumb` uses balanced `translate(...)`; Mortar forces hold-fire and hides
  the distance row; co-op touch helper is inline and reflects the touch toggle.
- Level-list wheel scrolling is limited to `#levelList` and uses pure
  `wheelSelectionStep` / `stepRoomSelection` helpers. Loadout chip reads
  `Loadout: X · Y ▾`; tank cards show derived stat lines; paused same-room
  loadout changes offer `Restart with new tanks` in both the room picker and
  Tanks, and Tanks restarts the room immediately.
- Visual registry renamed `touch-portrait-paused` to `touch-portrait-hint` and
  expects a live playing portrait scene with the hint pill.
- `docs/visual-catalogue/current/` is complete (85 scenes) at source `229d465`
  and was refreshed after the uppercase change in `334abc8`; it is development
  evidence, not aesthetic approval.

## Next action

Owner: push local commit `373e80c` to update PR #105, replace the empty PR body
with `.tmp/github/pr-88.md`, and squash-merge when ready.

## Open items

- PR #105 has an empty body; the sandbox has no GitHub write credentials.
- `tests/release/fullscreen-review-clip.spec.ts` has a known pre-existing
  native-fullscreen review-toggle hit failure (`#overlay` hit, also recorded for
  #94); the full release suite was not rerun for the later commits.
- Manual touch/desktop playtest, physical devices/controllers, Firefox/WebKit,
  full `npm run verify` (coverage, release, visual candidates) and build:single
  were not run for the later commits.
- Very short/square portrait viewports still share the compact overlay behavior
  (controls can overlay the arena); no extra portrait breakpoint was added.

## Verification

Local evidence on 2026-12-21:

- Local head `373e80c`: `npm run verify:fast` — exit 0 (format, lint, typecheck,
  unit: 59 files / 592 tests). Focused Chromium e2e (`fullscreen-menu-sizing`,
  `menu-session`, `mobile-layout`, `menu-layout`) via
  `.tmp/playwright.local.config.ts --workers=1` — exit 0, 94 passed.
- `290afb2`: full Chromium e2e via temporary config — exit 0, 163 passed (6.9m).
  Earlier focused release results are in the git history of this file and the
  PR draft. GitHub CI `verify` on `334abc8` — success.
- `npm run capture:visual:baseline` retry at `373e80c` failed at browser launch
  ("Target page, context or browser has been closed"); the saved baseline was
  unchanged. The complete catalogue refresh is `334abc8` at source `229d465`.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
Headless Chromium in this sandbox needs the SwiftShader launch args; raw local
runs used temporary configs under `.tmp/` so repository configs stayed
unchanged. See `docs/verification.md` and `AGENTS.md` for the durable procedure
and guardrails.
