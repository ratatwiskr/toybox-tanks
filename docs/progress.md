# Toybox Tanks — current progress

Updated: 2026-12-22

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feature/111-replace-mine-image` (Refs #111) replaces the box-like mine
artwork with the supplied yellow puck SVGs:

- `src/assets/svg/mine-unarmed.svg` is the standard puck for mines still
  arming; `src/assets/svg/mine-armed.svg` is the glowing, X-marked puck for
  armed and warning mines.
- Removed the superseded `tile-mine-armed.svg` asset, manifest entry, renderer
  selection, preload id, and its now-unused tests.
- Mine overlays (owner ring, pulsing light, warning ring) and gameplay geometry
  are unchanged.

## Next action

Owner: review the two mine states in a browser and refresh the mine visual
candidate if accepted.

## Open items

- No browser, e2e, release, or visual capture was run for the new SVG images;
  appearance is not visually verified by the implementing model.
- `docs/visual-catalogue/current/` was not refreshed.

## Verification

Local evidence on 2026-12-22 (working tree on
`feature/111-replace-mine-image`, based on `origin/main` `848d04f`; Node
`24.11.0` / npm `12.2.0`):

- `npx prettier --write docs/progress.md` — exit 0 (unchanged).
- `npm run verify:fast` — exit 0 (format, lint, typecheck, 62 files / 661
  tests).
- Focused Chromium `tests/e2e/svg-loader.spec.ts` — exit 1: browser process
  closed before launching a page (GPU process exit_code=256 / OOM-score
  permission errors); environment blocker, not a test result.
- Not run: full `npm run verify`, `test:coverage`, `maps:check`, release/visual
  suites, other browsers, browser check of the new mine images.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins `24.22.2` /
`11.19.1`). `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
