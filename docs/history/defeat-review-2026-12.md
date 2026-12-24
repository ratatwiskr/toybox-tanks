# Issue #120 defeat review (branch `feat/120-defeat-review`)

Frozen historical record (2026-12-24) of work on `feat/120-defeat-review`,
which `fix/124-any-vehicle-triggers-mines` builds on. Current branch facts live
in [../progress.md](../progress.md).

## Changes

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
- Earlier issue #121 UX improvements evidence is in
  [ux-improvements-2026-12.md](ux-improvements-2026-12.md).

## Verification (2026-12-24, branch `feat/120-defeat-review`)

Workspace used Node `24.11.0` / npm `12.2.0`.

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
