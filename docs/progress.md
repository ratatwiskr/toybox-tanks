# Toybox Tanks — current progress

Updated: 2026-12-24

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub.

## Active work

Branch `fix/124-any-vehicle-triggers-mines` (based on `main` after #128 merged
the #120 defeat review): issue #124 "Bug: any vehicle triggers mines".

- Armed mines now trigger on proximity to any living tank regardless of faction,
  including the planter, teammates, and allied enemies; arming mines stay inert
  and dead wrecks do not trigger. The contact-matrix comment, architecture
  contract, and `AGENTS.md` invariant were updated (ADR 0013).
- Prankster clears its own mine after laying: it retreats away for the arming
  duration, then keeps patrol and flee paths clear of its own live mines. No
  broad mine-avoidance AI was added; allied mines can still trigger it.
- Unit coverage adds same-faction proximity, arming inertness, dead-wreck
  immunity, moving planter clearance, and Prankster self-preservation. Fixtures
  that stood a tank on its own mine moved clear (`audio-events`, `mortar`).
- The merged #120 defeat review work is archived in
  `docs/history/defeat-review-2026-12.md`; earlier issue #121 evidence is in
  `docs/history/ux-improvements-2026-12.md`.

## Next action

Owner: review branch `fix/124-any-vehicle-triggers-mines`, playtest mine
self/ally triggers and Prankster behaviour, and apply GitHub/PR updates. After
review of the merged #120 visual changes, extract a fresh screenshot baseline
with `npm run capture:visual:baseline`; this #124 change is simulation-only and
adds no visual change or scene.

## Open items

- Full visual comparison/baseline capture and non-Chromium browser suites
  (`test:browsers`) were not run here; see Verification.
- Existing release fullscreen review hit-test flake after `context.spec.ts`
  under sandbox Chromium remains unresolved (see history); not retested here.
- Physical mobile controls, landscape hint feel, audible mix, and the #120
  defeat review panel on real touch hardware still need owner checks.
- Multi-Prankster rooms can still lose a Prankster to another Prankster's mine
  under full friendly fire; single-Prankster campaign probes survived without
  self-detonation.

## Verification

Local evidence on 2026-12-24 (working tree on
`fix/124-any-vehicle-triggers-mines`; workspace Node `24.11.0` / npm `12.2.0`):

- `npx vitest run tests/unit/mines.test.ts` — new same-faction proximity tests
  failed before the production change as expected, then passed after the change.
- Temporary Prankster probe (removed after measuring) showed self-detonation on
  the first laid mine at the arming tick in patrol and flee setups; after the
  movement fix, single-Prankster campaign-room probes survived without
  self-detonation (multi-Prankster deaths came from allied mines).
- `npm run verify:fast` — exit 0 (format, lint, typecheck, all unit tests).
- `npm run test:coverage` — exit 0 (simulation coverage thresholds met).
- Not run: full `test:e2e`, `test:release`, `test:browsers`, `verify`,
  `maps:check` (no map changes), and browser specs (no UI change).

## Environment

Sandbox has Node `24.11.0` / npm `12.2.0` (not the Volta pins in `package.json`).
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` with Chromium
revision `1248`/headless shell `156.0.8078.4`. See `docs/verification.md` and
`AGENTS.md` for the durable procedure and guardrails. Old `.tmp/` logs and
handoffs are still piled up and can be cleaned up.
