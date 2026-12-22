# Toybox Tanks — current progress

Updated: 2026-12-22

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Local branch `docs/evergreen-guidance-cleanup` (not pushed): evergreen
documentation cleanup.

- Rewrote and trimmed `AGENTS.md`, `README.md`, and the active docs. Added
  `docs/README.md` as the docs map and source-of-truth lookup, with contents lists
  where lookup helps. Removed volatile counts/numbers, stale PR/status narrative,
  and duplicated historical detail; docs now point to source files instead.
- Deleted superseded migration/OpenCode handoffs, plan folders, task notes,
  evidence notes, and the stale asset-integration plan. Moved the original Gate A
  baseline to `docs/history/baseline-2026-11.md` and updated the history index.
  Removed historical files remain in git history.
- Added ADR 0010 to record status corrections and source pointers for earlier ADRs
  without editing accepted ADRs. Added the durable rule to write a new ADR and
  link earlier records.
- Added the screenshot rule: keep `tests/visual/catalogue-support.ts` scenes
  current and remind the owner to extract a new screenshot baseline
  (`npm run capture:visual:baseline`) for visual-relevant changes on a branch.
- Added handoff and temp-file guidance: agents may write issue/PR-named
  handoffs under `.tmp/handoffs/` to split large tasks across sessions, must
  name `.tmp/github/` files by PR or issue number, and must call out stale
  `.tmp/` files for cleanup. Replaced commit-SHA requirements with branch and
  working-tree context.

## Next action

Owner: review the local branch and apply GitHub updates if wanted. This docs-only
change has no visual-relevant edits, so no new screenshot baseline is required.

## Open items

- Earlier ADRs 0002, 0004, 0007, 0008, and 0009 were intentionally not edited;
  ADR 0010 explains their stale lineage/status notes and dead links to deleted
  plan or asset documents, which remain in git history.
- No production code, tests, dependencies, CI, or configuration changed.

## Verification

Local evidence on 2026-12-22 (working tree on
`docs/evergreen-guidance-cleanup`; Node `24.11.0` / npm `12.2.0`):

- `npx prettier --write` on changed markdown — exit 0.
- `npm run format:check` — exit 0.
- Relative-link check over active docs — 0 missing targets, exit 0.
- `git diff --check` — exit 0.
- Not run: unit, coverage, browser, e2e, visual, release suites (docs-only
  change).

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
