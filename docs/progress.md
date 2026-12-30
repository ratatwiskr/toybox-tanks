# Toybox Tanks — current progress

Updated: 2026-12-30

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `feat/139-136-easy-mode-friendly-fire` (local branch from `main`):
issues #139 "Add easy mode" and #136 "Friendly fire toggle in options",
implemented together.

- New `src/sim/rules.ts` owns session rule settings: per-player easy mode and
  friendly-fire mode defaults, cycling helpers, live world updates, and the
  shooter freeze helper. `World.rules` carries the settings; ADR 0017 records the
  decision.
- Options has new session rows: Friendly fire (`On`, `Off`, `Self-hit`,
  `Freeze`), P1 help and P2 help (`Off`, `2 hits`, `3 hits`, `Invulnerable`).
  Changing rules while paused updates the live world in place; new rooms and
  restarts keep the session rules.
- Easy mode gives extra hits with spark feedback or full invulnerability with
  hit feedback. `damage()` keeps assisted tanks alive and only the final hit
  disables a multi-hit tank; horde downs count only on destruction.
- Friendly fire off lets same-faction shells pass and protects same-faction
  blasts. Self-hit redirects a teammate shell or blast hit to the shooter.
  Freeze redirects it to a short shooter lock that blocks movement, aim, and
  fire in the sim.
- Renderer shows remaining-hit pips for multi-hit tanks, an invulnerability ring,
  and a freeze ring. Test bridge scenario options accept `rules`, and snapshots
  include rules, `maxHp`, `invulnerable`, and `freeze`.

## Next action

Owner review: compare screenshots for Options and gameplay with easy mode and
freeze cues, then extract a fresh screenshot baseline with
`npm run capture:visual:baseline`; review the new menu labels and playtest the
easy modes and friendly-fire variants. Add a PR after review.

## Open items

- Browser e2e, full `verify`, `test:release`, and `test:browsers` were not run.
  CI is authoritative. Owner playtesting should confirm freeze feel, easy-mode
  hit feedback, and Options layout on touch devices.
- Visual baseline was not refreshed because this branch adds visible Options
  rows and new overlay cues.

## Verification

Local evidence on 2026-12-30 (working tree on
`feat/139-136-easy-mode-friendly-fire`; workspace Node `24.11.0` / npm `12.2.0`):

- `npm run verify:fast` — exit 0 (format check, lint, typecheck, all unit tests;
  71 files / 776 tests), including new `tests/unit/rules.test.ts` and test-bridge
  scenario rule coverage.
- Focused browser checks passed with a temporary Playwright config that added
  `--no-sandbox --use-gl=swiftshader --enable-unsafe-swiftshader` (removed after
  the run; the default config crashed the Chromium GPU process before launch):
  - `tests/e2e/smoke.spec.ts -g "rule option toggles" --workers=1` — exit 0.
  - `tests/e2e/menu-layout.spec.ts -g "options fits without scrolling|options rows stack" --workers=1`
    — exit 0 (8 tests).
  - `tests/e2e/smoke.spec.ts -g "keyboard focus wraps|visual option toggles" --workers=1`
    — exit 0 (2 tests).
- Not run: `maps:check` (no map changes), full `test:e2e`, `test:release`,
  `test:browsers`, full `verify`, coverage, visual catalogue comparison/capture.

## Environment

Sandbox Node and npm differ from the Volta pins in `package.json`. Chromium is
available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
