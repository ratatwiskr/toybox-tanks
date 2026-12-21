# Toybox Tanks — current progress

Updated: 2026-12-21

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #88 (UI/UX polish) is implemented locally on branch
`feature/88-ui-ux-polish`, commit `290afb2` (from `main` `a425895`).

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
  `Loadout: X · Y ▾`; tank cards show derived stat lines; paused loadout changes
  offer `Restart with new tanks` and restart the room immediately from Tanks.
- Visual registry renamed `touch-portrait-paused` to `touch-portrait-hint` and
  now expects a live playing portrait scene with the hint pill.

## Next action

Owner can review, push `feature/88-ui-ux-polish` and apply the PR draft at
`.tmp/github/pr-88.md` (no GitHub write credentials in the sandbox).

## Open items

- No PR opened/updated by agent; no push performed.
- `docs/visual-catalogue/current/` was not recaptured; its saved scene still
  uses the old `touch-portrait-paused` id. Run the development capture/compare
  workflow before treating catalogue evidence as current; captures are not
  aesthetic approval.
- Focused release spec `tests/release/fullscreen-review-clip.spec.ts`: 5 passed,
  1 failed on the known native-fullscreen review-toggle hit test (`#overlay`
  hit), the same existing environment failure recorded for #94. Not a #88
  regression; the test's fullscreen compact assertion was updated for the new
  non-compact behavior.
- Manual touch/desktop playtest, physical devices, Firefox/WebKit, full
  `npm run verify` (coverage, release, visual) and build:single were not run.
- Very short/square portrait viewports still share the compact overlay behavior
  (controls can overlay the arena); no extra portrait breakpoint was added.

## Verification

Local evidence at commit `290afb2` (working tree tested before the docs-only
progress commit), 2026-12-21:

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit: 59 files / 592
  tests).
- Full Chromium e2e via temporary `.tmp/playwright.local.config.ts --workers=1`
  — exit 0, 163 passed (6.9m). The temp config supplies the sandbox-required
  `--disable-gpu --use-gl=swiftshader --enable-unsafe-swiftshader` launch args;
  no repo Playwright config was changed.
- `npm run build:context` — exit 0. Focused release
  `tests/release/fullscreen-review-clip.spec.ts` via temporary local config —
  exit 1: 5 passed, 1 known review-toggle hit failure described above.
- All app UI text uppercase follow-up: `npm run verify:fast` exit 0; Chromium
  e2e for `menu-layout`, `hud-layout`, and `mobile-layout` exit 0, 91 passed.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
Headless Chromium in this sandbox needs the SwiftShader launch args above; raw
local runs used temporary configs under `.tmp/` so repository configs stayed
unchanged. See `docs/verification.md` and `AGENTS.md` for the durable procedure
and guardrails.
