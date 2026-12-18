# Toybox Tanks — current progress

Updated: 2026-12-18

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Issue #83 PR 5 (shared revive + one appended authored room) is in planning/first-slice
implementation on `feature/83-pr5-shared-revive`, branched from `main` @ `1517da5`.
PR #92 (PR 4: Striker & Mortar) is merged to `main`; its evidence moved to
[`docs/history/issue-83-pr4-2026-12.md`](history/issue-83-pr4-2026-12.md).
The PR 5 plan is in `docs/plans/pr5-shared-revive/` and was committed as `973cf0d` (`Refs #83`).

Slices 01–02 are implemented in the working tree: revive constants/state, post-move hold progress,
one shared charge per co-op room, revive-only protection via `tank.invuln`, damage protection,
wreck progress ring, revive HUD text, and test-bridge/visual scenes. No PR/branch push or GitHub
write has been made.

## Next action

Implement slice 03 (new room, catalogue, ADR/docs) from `docs/plans/pr5-shared-revive/`.
Confirm the locked decisions in `COMMON.md` if the owner changes them before further implementation.

## Open items

- Add the second authored room by appending to `MAPS`; preserve existing room order.
- Add visible revive progress/protection state and test-bridge scenarios (slice 02).
- Refresh visual catalogue evidence; it is development evidence, not aesthetic approval (ADR 0001).
- Owner playtest and GitHub update/push/merge for PR 5 are not done.
- Physical device/controller, shared-keyboard, real Safari/iOS and touch-feel checks are separate
  (see `docs/verification.md`).

## Verification

Latest local evidence (Node `24.22.2` / npm `11.19.1`, Volta):

- Working tree on `feature/83-pr5-shared-revive` after slice 02: `npm run verify:fast` — exit 0
  (57 files / 523 tests). Focused `npx vitest run tests/unit/renderer.test.ts
tests/unit/hud-model.test.ts tests/unit/test-bridge.test.ts tests/unit/visual-scenes.test.ts`
  — exit 0 (86 tests).
- PR 4 merged-SHA evidence is archived in `docs/history/issue-83-pr4-2026-12.md`.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for the
durable procedure and guardrails.
