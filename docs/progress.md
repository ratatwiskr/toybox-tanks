# Toybox Tanks — current progress

Updated: 2026-12-19

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #83 PR 5 (shared revive + one appended authored room) is in progress on
`feature/83-pr5-shared-revive` (up to date with `origin/feature/83-pr5-shared-revive`).
Base is `main` @ `1517da5` (PR 4 / #92 merged; evidence in
[`docs/history/issue-83-pr4-2026-12.md`](history/issue-83-pr4-2026-12.md)).
The PR 5 plan is in `docs/plans/pr5-shared-revive/`.

Implemented and pushed (CI reported green by owner):

- `973cf0d` — PR 5 phased plan.
- `1988f8d` — slice 01 sim revive rules (state/constants, proximity hold, one shared
  co-op charge, revive-only protection, damage gate, tests).
- `26ebc40` — slice 02 rendering/HUD/test bridge (wreck progress ring, disabled HUD
  revive status, bridge snapshots/scenarios, visual scenes/catalogue entries).
- `2fcbad8` — slice 03 map/docs/tests: appended `Second Chance` (20th room) after
  `Prank Alley`, ADR 0008, architecture/verification updates, config/map/revive tests.

## Next action

Re-run `npm run capture:visual:baseline` on a quiet working tree (or from a clean temp worktree)
so the catalogue can be published as a single-revision dev evidence snapshot; current staging is
complete for 80 scenes but unpublished because local docs changed during capture. Do not claim
aesthetic approval. Then decide whether to commit the small README/progress doc fixes and ask the
owner to apply `.tmp/github/pr-83-pr5.md` to GitHub.

## Open items

- Development visual catalogue baseline has not been refreshed for the new revive/room
  scenes in this session; compare was started but its final result is not recorded here.
- Owner playtest and GitHub PR text update/merge are not done.
- Physical device/controller, shared-keyboard, real Safari/iOS and touch-feel checks are
  separate (see `docs/verification.md`).

## Verification

Latest local evidence (Node `24.22.2` / npm `11.19.1`, Volta):

- Working tree on `feature/83-pr5-shared-revive` @ `2fcbad8` (clean, pushed): `npm run verify:fast` — exit 0
  (57 files / 525 tests). `npm run maps:check` — exit 0 (20 rooms checked: 0 invalid,
  46 warnings; includes expected spawn-LOS warnings for `Second Chance`).
- `npm run test:visual:compare` — exit 1 (2026-12-19, local). Playwright completed 79 scenes in 9.5m;
  comparison reported differences/coverage mismatch against the existing checkpoint and did not update the baseline.
  New revive/room scenes are present in compare manifests/artifacts (`ui-revive-*`, `revive-*`,
  `campaign-second-chance-start`) under `test-results/visual-review/`.
- `npm run capture:visual:baseline` — exit 1 (2026-12-19, local). Captured 80/80 scenes to
  `test-results/visual-baseline-staging/` but did **not** replace `docs/visual-catalogue/current/`
  (`complete: false`, `runError: "Source changed during capture; this is not a single-revision catalogue."`).
  Cause: local doc edits (`README.md`/`docs/progress.md`) happened during the run. Re-run capture on a quiet tree to publish dev evidence (not aesthetic approval).
- Owner reported CI green for pushed commits.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
