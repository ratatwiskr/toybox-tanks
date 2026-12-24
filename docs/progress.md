# Toybox Tanks — current progress

Updated: 2026-12-24

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/120-defeat-review`: issue #120 "Ensure last game state is visible".

- On defeat (campaign and horde), the simulation freezes in the `defeat` state
  and the application keeps the arena visible behind a compact stage review
  panel instead of opening the modal dialog immediately. The panel shows the
  defeat title, the disabled-tank message or core horde run stats and new-best
  badge, and Retry (R) / Details (Summary) actions.
- Details opens the existing campaign defeat dialog or structured horde summary
  only on explicit request. Retry, R, Escape/menu back, the pause button, gamepad
  navigation/confirm/back, keyboard arrows, and Tab focus work on the review
  surface; touch controls stay hidden while the frozen field is reviewed.
- Added `src/presentation/defeat-review.ts` with unit tests, an end-to-end
  scenario option to open defeat details, defeat-freeze unit coverage, updated
  menu-layout e2e coverage, and updated visual catalogue scenes
  (`ui-horde-defeat-review`, `ui-defeat-details`, `ui-defeat-review-compact`;
  ordinary defeat scenes now capture the review view, while `ui-horde-defeat`
  keeps the summary dialog).
- Earlier issue #121 UX improvements evidence moved to
  `docs/history/ux-improvements-2026-12.md`.

## Next action

Owner: review branch `feat/120-defeat-review`, inspect the updated visual scenes,
and apply GitHub/PR updates. After review, extract a fresh screenshot baseline
with `npm run capture:visual:baseline`; `docs/visual-catalogue/current/` still
records the earlier checkpoint and was not overwritten here.

## Open items

- Full visual comparison/baseline capture and non-Chromium browser suites
  (`test:browsers`) were not run here; see Verification.
- Existing release fullscreen review hit-test flake after `context.spec.ts`
  under sandbox Chromium remains unresolved (see history); not retested here.
- Physical mobile controls, landscape hint feel, audible mix, and the new
  defeat review panel on real touch hardware still need owner checks.

## Verification

Local evidence on 2026-12-24 (branch `feat/120-defeat-review`; workspace Node
`24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- Focused Chromium e2e with a temporary sandbox launch config
  (`--no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader`; config
  removed after the run) for `tests/e2e/menu-layout.spec.ts`: defeat review,
  horde review stats/summary, retry from review, and defeat/horde-defeat layout
  fits at desktop and touch viewports — all passed.
- Selected visual comparison with a temporary sandbox copy of the read-only
  review config (`ui-defeat`, `ui-defeat-tanks`, `ui-defeat-details`,
  `ui-defeat-review-compact`, `ui-horde-defeat`, `ui-horde-defeat-review`) —
  exit non-zero as expected because the saved checkpoint predates the branch,
  has a different workspace Node version, and lacks the new scenes. Inspected
  actual captures under `test-results/visual-review/`; baseline files were not
  changed.
- Not run: full `test:e2e`, `test:release`, `test:browsers`, `verify`,
  `maps:check`, and coverage.

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`/headless shell `156.0.8078.4`. See `docs/verification.md` and
`AGENTS.md` for the durable procedure and guardrails. Old `.tmp/` logs and
handoffs are still piled up and can be cleaned up.
