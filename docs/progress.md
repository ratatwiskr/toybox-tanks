# Toybox Tanks — current progress

Updated: 2026-12-22

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `fix/109-bulwark-shield`: fix Bulwark front bumper failing to catch
eligible direct frontal shell hits (issue #109).

- Root cause: an eligible front-arc deflection could leave the shell moving back
  into the tank contact circle, or the shell already overlapped the circle when
  the Bulwark moved or was pushed onto it. The bumper emitted its event and
  cooldown, then the same shell hit the Bulwark again in the same fixed step and
  disabled it.
- Fix: `resolveBumperDeflection` in `src/sim/bulwark.ts` keeps the flat-plate
  normal when that reflection sends the shell clear of the contact circle, uses
  the contact radial normal for grazing or overlapping contacts, and places the
  shell just outside the contact circle. `src/sim/combat.ts` uses it.
- Added ADR 0011 to record the correction to ADR 0009's separation normal
  without editing ADR 0009, and updated the architecture contract and docs index.
- Tests added in `tests/unit/bulwark.test.ts` reproduced the failure first:
  overlapping front contacts and oblique front contacts produced a bumper event
  followed by same-step damage before the fix.
- Review follow-up: an overlapping contact near terrain could place the deflected
  shell inside a wall, and `rayBox` ignored rays that start inside a box, so the
  shell passed through. `rayBox` now reports a conservative ambiguous contact at
  the origin; a new test reproduced the wall pass-through first. The deflection
  geometry property test now also covers outward-radial overlapping contacts,
  and the stale `canDeflectShell` comment is corrected.

## Next action

Owner: review the branch, playtest Bulwark in horde and campaign, and
apply GitHub updates if wanted. Rendering behavior did not change, so no new
screenshot baseline is required.

## Open items

- ADR 0009 remains unedited; ADR 0011 records the corrected deflection geometry.
- Browser, e2e, visual, release, and browser-matrix suites were not run here;
  see Verification.

## Verification

Local evidence on 2026-12-22 (working tree on `fix/109-bulwark-shield`; Node
`24.11.0` / npm `12.2.0`):

- Failing tests first: new `tests/unit/bulwark.test.ts` cases failed with the
  Bulwark disabled after the bumper event, and the wall-clearance case failed
  with the shell passing into the wall.
- `npm run verify:fast` — exit 0 (format, lint, typecheck, unit tests).
- `npm run test:coverage` — exit 0 (simulation coverage thresholds pass).
- Not run: `maps:check`, browser e2e, visual, release, and browser-matrix
  suites (no map, UI, or rendering changes).

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"`.
See `docs/verification.md` and `AGENTS.md` for the durable procedure and
guardrails.
