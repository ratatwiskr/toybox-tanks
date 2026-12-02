# Toybox Tanks — current progress

Updated: 2026-12-02

This file records **current state only**. Do not append a new historical section for
completed work. When work merges or is superseded, leave one line here and move its
detailed evidence to `docs/history/<topic>-<year>-<month>.md` (index:
`docs/history/README.md`). Git retains earlier revisions:
`git log --follow -- docs/progress.md`.

Live PR, CI and deployment state is authoritative on GitHub. The snapshot below is
a convenience, not permission to infer merge state.

## Active work

None. Issue #58 (S3 and A1–A4) is fully merged: A4 as PR
[#66](https://github.com/ratatwiskr/toybox-tanks/pull/66) at `1dbe911` on
2026-12-01, after A3 (PR [#65](https://github.com/ratatwiskr/toybox-tanks/pull/65)
at `99d2913`), A2 (PR [#64](https://github.com/ratatwiskr/toybox-tanks/pull/64) at
`cdbc984`), A1 (`b2bdd8d`), and the S3 answer (PR
[#63](https://github.com/ratatwiskr/toybox-tanks/pull/63) closed without merging).
Detailed evidence is archived in
[`docs/history/issue-58-a4-svg-effects-2026-12.md`](history/issue-58-a4-svg-effects-2026-12.md)
and
[`docs/history/issue-58-art-svgs-2026-11.md`](history/issue-58-art-svgs-2026-11.md).

## Feature summary

All manifest-listed SVG art is merged and checked in: seven tanks, wall, three cork
stages, two shells, two mines, pom and marker, and five effects. The renderer draws
each through the manifest with independent procedural fallback and one aggregated
warning for failed ids. `fx-explosion` and `decal-scorch` remain deliberately
unused until the world gains matching state; see the A4 history record. No
gameplay, timing, collision, or overlay behavior changed.

## Open items

- Owner: review the `effects-atlas` and A4-affected candidate captures in
  `docs/visual-catalogue/current/index.html` for formal visual approval, then close
  issue #58. Playtesting already passed.
- Formal visual regression remains deferred (ADR 0001); local visual approval is
  owner-owned.
- No code, CI, guardrail, or formal visual-baseline change is pending for issue
  #58.

## Verification

This closeout changed `docs/progress.md`, `docs/history/README.md`, and moved the
A4 handoff into history; no source or test files changed. On 2026-12-02,
`npm run format:check` passed and `npm run verify:fast` passed with 44 files / 431
unit tests. Implementation verification remains in the A4 history record.

## Environment

Node `24.22.2`, npm `11.19.1` (Volta). Raw Playwright commands need
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/ms-playwright"`; the three visual workflow
commands handle this internally. See `docs/verification.md` and `AGENTS.md` for
the durable procedure and guardrails.
