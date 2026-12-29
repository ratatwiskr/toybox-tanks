# Historical records

These files hold frozen evidence for completed, merged, closed, or superseded
work. They are **not** current instructions and are not read by default.

Authority, in order:

1. GitHub issues, pull requests, and check runs — live PR/CI/deployment state.
2. `docs/progress.md` — local branch snapshot, verification, blockers, next action.
3. `docs/architecture.md`, `AGENTS.md`, and `docs/adr/` — durable behavior and
   settled decisions.
4. This directory — why a past choice was made, its exact commands/CI result, and
   whether a closed proposal was already rejected.

Do not treat a historical record as an assignment, an open PR, or permission to
repeat completed work. If a decision here conflicts with `AGENTS.md`, an ADR, or
current code, the current authority wins; report the conflict instead of guessing.

## Retrieval

Git retains every earlier revision of the progress notes:

```sh
git log --follow -- docs/progress.md   # how the current-state file evolved
git show <sha>:docs/progress.md        # a specific past snapshot
git log --oneline --all -- <path>      # when a file changed
git show <sha> --stat                  # what a historical milestone contained
```

The archive below keeps the useful narrative in one place. It is not the only
copy, so do not add new work here: update `docs/progress.md` while work is active,
then move its detailed evidence here when the work merges or is superseded.
Superseded plans, handoffs, and task notes that are not listed below were
deleted; git history keeps them (`git log --all -- <path>`).

## Index

| File                                                                                     | Covers                                                                                                                 |
| ---------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| [baseline-2026-11.md](baseline-2026-11.md)                                               | Gate A baseline of the original prototype: source organization, observed behavior, config, maps (2026-11-06).          |
| [enemy-variety-2026-11.md](enemy-variety-2026-11.md)                                     | Enemy kinds, mines, secondary weapon, touch secondary button, issue #38 campaign rooms 1–15 (PR #42).                  |
| [assets-and-audio-2026-11.md](assets-and-audio-2026-11.md)                               | Issue #24 adapter hardening and floor art (PR #40), audio port (PR #37).                                               |
| [visual-and-presentation-2026-11.md](visual-and-presentation-2026-11.md)                 | Issue #22 visual comparison workflow, independent tank body rotation (PR #31).                                         |
| [merged-baselines-and-mobile-2026-11.md](merged-baselines-and-mobile-2026-11.md)         | Map borders (PR #14), cork and Cork Keep (PR #19, not #15), mobile/tablet input (PR #17).                              |
| [issue-58-art-svgs-2026-11.md](issue-58-art-svgs-2026-11.md)                             | Issue #58 A1–A3: SVG manifest/loader, wall/cork art (PR #64), tank art (PR #65).                                       |
| [issue-58-a4-svg-effects-2026-12.md](issue-58-a4-svg-effects-2026-12.md)                 | Issue #58 A4: shell/mine/pom/effect SVGs, validator hardening (PR #66).                                                |
| [issue-83-pr4-2026-12.md](issue-83-pr4-2026-12.md)                                       | Issue #83 PR 4: Striker/Mortar chassis, shootable mines, Mortar arcs (PR #92).                                         |
| [issue-103-polish-2026-12.md](issue-103-polish-2026-12.md)                               | Issue #103 fixes and improvements: aim budget, mine stock, bumpers, map validation (PR #106).                          |
| [horde-mode-2026-12.md](horde-mode-2026-12.md)                                           | Issue #107 horde mode: arenas, gates, wave director, solid vehicles, wave-end revive (PR #108).                        |
| [ux-improvements-2026-12.md](ux-improvements-2026-12.md)                                 | Issue #121 UX improvements: fullscreen menu item, scrolling level select, Tanks confirmation, horde summary (PR #123). |
| [defeat-review-2026-12.md](defeat-review-2026-12.md)                                     | Issue #120 defeat review panel on the frozen field (branch `feat/120-defeat-review`).                                  |
| [level-preview-bumpers-2026-12.md](level-preview-bumpers-2026-12.md)                     | Issue #126 level-select bumper previews and bridge room option (PR #142).                                              |
| [issue-125-mortar-bounce-preview-2026-12.md](issue-125-mortar-bounce-preview-2026-12.md) | Issue #125 Mortar bounce preview removal (PR #143, branch `fix/125-mortar-bounce-preview`).                            |
