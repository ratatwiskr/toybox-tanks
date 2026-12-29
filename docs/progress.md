# Toybox Tanks — current progress

Updated: 2026-12-29

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Local branch `feat/149-iron-curtain-steppe` (based on `main`; not pushed): issue
#149 "Add red alert like theme".

- New theme `content/themes/iron-curtain-steppe/` adds the issue #149 SVG
  overrides for enemy tanks, Mortar/Bulwark player variants, props, shells,
  poms, mines, effects, and decals. The later revised Mortar, Mortar P2, Lobber,
  mortar-shell, pom, and pom-marker art from the issue description is used.
  Omitted art falls back to `default`; `fx-spark` and `fx-poof` are scaled into
  the default 160-unit `viewBox` so validation keeps them aligned.
- Theme README and unit tests cover the derived label, exact override set,
  default-art fallback, and checked-in validation. Style-cycle expectations in
  the themes e2e and single-file release specs include the new theme.
- One new catalogue scene `theme-iron-curtain-steppe-svg-atlas` (standard
  `svg-atlas` fixture with theme `iron-curtain-steppe`) is registered in
  `tests/visual/catalogue-support.ts`.
- Superseded #125 notes moved to
  `docs/history/issue-125-mortar-bounce-preview-2026-12.md` and indexed.

## Next action

Owner: review the new theme and the `theme-iron-curtain-steppe-svg-atlas`
captures, then open a PR and apply GitHub updates. No remote changes were made.

## Open items

- The baseline refresh also records visual changes already merged on `main` but
  missing from the saved checkpoint: new `mortar-aim-guide`, `guide-halos`, and
  `guide-halos-off` scenes, plus updated shell/trail/mortar artwork in existing
  scenes.
- Sandbox Chromium closed before opening pages with the default Launch config.
  Both browser runs used a temporary software-GL/no-sandbox config that was
  reverted after each run and not committed.
- Not run: `maps:check` (no map changes), `test:coverage`, full `test:e2e`,
  `test:release`, `test:browsers`, full `verify`. CI is authoritative.

## Verification

Local evidence on 2026-12-29 (branch `feat/149-iron-curtain-steppe`; workspace
Node `24.11.0` / npm `12.2.0`):

- `npx vitest run tests/unit/themes.test.ts tests/unit/theme-validation.test.ts tests/unit/visual-scenes.test.ts`
  — exit 0.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npx playwright test --project=chromium tests/e2e/themes.spec.ts`
  with the temporary software-GL launch config — exit 0.
- `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npm run capture:visual:baseline`
  with the temporary catalogue config — exit 0; saved development checkpoint
  replaced with a complete capture. `docs/visual-catalogue/current/` is
  overwriteable development evidence, not approved baselines.
- Focused inspection of `theme-iron-curtain-steppe-svg-atlas` captures shows the
  issue art rendered on the dummy atlas map.

## Environment

Sandbox Node and npm differ from the Volta pins in `package.json`. Chromium is
available under `PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
