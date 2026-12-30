# Toybox Tanks — agent instructions

## Mission

Maintain a small browser-based couch co-op tank game. Reliable local two-player
controls, readable one-bounce combat, toy-like presentation, and forgiving
cooperation take priority over infrastructure or extra content. This file holds
durable rules, not status: use `docs/README.md` for the docs map and source
lookup, `docs/progress.md` and GitHub for current state, and `docs/history/` for
history. Never infer merge state from a branch name, handoff title, or this file.

## Before editing

- Read this file, nested instructions, `docs/progress.md`,
  `docs/architecture.md`, `docs/verification.md`, relevant ADRs, and tests. Use
  `docs/history/` and immutable references only for past behavior and decisions,
  not task queues; never reopen closed or superseded work.
- Preserve user changes; make the smallest coherent change. One slice per PR
  when an issue lists slices, in order; otherwise one issue per PR. If a
  requirement is unclear or differs from the issue, stop and comment.
- Commit local checkpoints as you go, at least once after each turn and several
  times during a turn. Use `Refs #<issue>` (never `Fixes`/`Closes` unless asked).
  Do not push, rewrite history, rebase, merge, deploy, or change remotes or
  branch protection.
- Preserve current behavior unless the active slice changes it; approved roadmap
  decisions do not apply early. Update affected rules and tests in the changing
  slice or the issue's cleanup slice. Update `docs/progress.md` with actual
  evidence except for roadmap #49 work, which uses PR descriptions.
- Write evergreen docs: update only for durable rules or contracts (no dev logs)
  and never put volatile counts or numbers in guidance or docs (rooms, arenas,
  enemies, scenes, sounds, files, tests, branch/PR/version state, commit SHAs,
  tuning values).
  Point to the source instead (`src/sim/`, `src/audio/`,
  `tests/visual/catalogue-support.ts`, `src/test-bridge.ts`, `package.json`; more
  in `docs/README.md`). Frozen `docs/history/` records are exceptions.
- Use progressive disclosure: lead with current state and the next decision, keep
  sections short, add contents lists where lookup helps, and link instead of
  duplicating. Move valuable history to `docs/history/` and delete superseded
  plans, handoffs, and task notes; git keeps removed files. Keep
  `docs/progress.md` current-state only.
- `reference/toybox-tanks.original.html` and `reference/toybox-tanks.html` are
  immutable; never edit, reformat, overwrite, or load them as runtime. Follow
  ADRs: do not edit accepted ADRs, record new decisions or corrections in a new
  ADR and link both. Preserve the ADR 0002 cork gameplay contract; ADR 0005
  supersedes only its procedural presentation choice, and ADR 0010 records status
  corrections for earlier ADRs. Do not start backlog items without assignment.

## Product invariants

- Co-op is primary; solo has one actual player. Keep free 2D movement, normalized
  diagonals, independent turret aim, persistent direction after release, fixed
  logical coordinates with aspect/DPR handling, and a letterboxed arena that
  never reveals extra area on wide screens.
- All shells and blasts hurt every living tank, including the shooter after owner
  grace and allies. Armed mines trigger on proximity to any living tank regardless
  of faction, including the owner and allies. Living vehicles are solid in every
  mode: they block and push apart without collision damage. Sentries clear horde gates, moving enemies steer
  around allies, and direct enemy fire waits while an ally blocks the shot line.
  Two shells that touch mid-air are both removed, any faction.
- Default ruleset is the one-hit ruleset (ADR 0006): every tank dies in one hit,
  teammate fire is lethal, magazine/recharge rules come from `src/config.ts` and
  chassis definitions, no post-hit invulnerability or active-shell cap, shared
  retry including one survivor, and defeat wins a same-step final trade. Session
  Options can still choose per-player easy mode (extra hits or invulnerability
  with hit feedback) and a friendly-fire mode (On, Off, self-hit, or shooter
  freeze); defaults stay one-hit and lethal, and restart keeps session rules
  while resetting world state. Use git history and closed issues for A/B
  comparison.
- Chassis rules live in `src/sim/chassis.ts` and ADRs 0007/0009/0012 (default
  loadout and solo player there). Decoy is faster than Striker with no turret or
  weapons; enemy targeting prefers an eligible visible lure over other players
  without changing ally-blocking, shell ownership, or friendly fire. Armed
  mines are shootable by any shell; one mine per tank and remote detonation
  stay. Mortar lobs only (tap = minimum range, hold extends it), cannot aim or
  fire while driving, and has a post-launch ground lock. Player arcs share mine
  blast; Lobber poms keep chip blast. Tap/hold and lock state stay in the sim,
  not in `Command`.
- Bruiser keeps one-bounce behavior; its configured HP follows the active
  ruleset. Ordinary shells get one permanent-wall bounce, then the next contact
  removes them; sweep full paths and muzzle travel, resolve earliest impact,
  preserve remaining travel and separation, bound processing, and keep
  conservative ambiguous-corner termination. Cork absorbs qualifying contacts
  instead of reflecting; keep its three-hit contract from ADR 0002. Keep visible
  feedback and the original one-bounce/terrain contact contracts.
- Disabled players stay visible; one survivor can finish; next room restores both.
  Same-tick defeat wins over victory. Commit outcomes once, stop combat, and clear
  shells. Restart resets all world and adapter state, including IDs, timers,
  effects, and cross-device release gates.
- Preserve campaign rooms and order; additions or reordering need assignment.
  Every authored map must pass validation. Preserve menu, solo/co-op, pause,
  retry, transition, completion, replay, focus-loss/hidden-tab pause and input
  clearing, keyboard overlay activation, and game-key default prevention.
- Room select or Options over a live session is a view over the current world; it
  preserves the World, audio session, and paused state until an explicit launch
  or confirmed restart/leave.

## Architecture and maps

- Simulation is DOM/Node-free with explicit world state, time, and commands: no
  real-time reads, scheduling, polling, drawing, or global randomness. Reset
  injected randomness with the world; cosmetic render randomness may vary. Fixed
  steps stay separate from rendering with bounded catch-up; no cross-platform
  float determinism promise, but same-runtime inputs must reproduce state.
- Adapters emit commands; rendering only reads state; application code
  orchestrates. No second combat/progression implementation in UI or tests.
- Maps/config stay data-driven and validated; map size, symbols, borders, spawn
  rules, and horde arenas live in `src/sim/maps.ts`. Cork destruction must affect
  movement, shells, sight, and aim guides consistently. Reject invalid startup
  maps safely; `maps:check` uses the same validator (see `docs/verification.md`).
- Prefer small modules and plain data/functions. No engine swap, ECS, DI
  framework, networking, plugin system, or speculative infrastructure. Preserve
  hosted and offline single-HTML releases without external resources; keep test
  bridges out of production builds, even with `?test=1`.

## Screenshot coverage and verification

- Treat screenshot coverage as part of any assigned visual change: new states,
  damage stages, effects, interactions, map situations, and responsive,
  orientation, and fullscreen layouts. Explain gaps. Keep
  `tests/visual/catalogue-support.ts` and existing renderer/test-bridge fixtures
  current; add or adjust scenes when visible behavior changes. Reuse named scenes
  and standard views; no separate renderer, fake fullscreen, fixed sleeps,
  duplicated gameplay logic, or unrelated fixtures.
- `docs/development-workflow.md` owns the procedure (`capture:visual:baseline`,
  `test:visual:compare`, `test:visual:report`). When a branch contains
  visual-relevant changes, always remind the owner to extract a new screenshot
  baseline (`npm run capture:visual:baseline`) after comparison and review, and
  state that reminder in the final report and PR.
- `docs/visual-catalogue/current/` is overwriteable development evidence, not an
  approved expectation or aesthetic approval. Compare before replacing it,
  preserve uncommitted owner captures, refresh only when the assignment includes
  catalogue updates, and never hide differences by overwriting it. Formal review
  and CI visual regression are deferred (ADR 0001). Record scene IDs, commands,
  exits, artifacts, and limits; report blockers instead of claiming appearance
  was inspected. Images do not replace mechanical tests or playtesting.
- During iteration, run `verify:fast` and only the affected browser spec or
  `-g` test name (see Focused self-validation in `docs/verification.md`). Defer
  the full e2e and `verify` suites to CI unless full local evidence is needed;
  report checks not run. Run browser suites sequentially; CI is authoritative,
  not the Git hook. Never claim an unrun, skipped, or blocked check passed;
  record branch/working-tree context rather than commit SHAs (rebase and squash
  make SHAs stale), plus environment, commands, exits, artifacts, and limits.
  Test-writing rules (TDD, banned shortcuts, selector rules, manual hardware
  limits, e2e project/worker rules) are in `docs/verification.md`.
- Browser tests select app elements with `data-testid` (`getByTestId`). Do not
  select app controls by CSS class, layout id, or arbitrary `data-*` hooks.
  Keep role/name and text queries for accessibility, labels, and focus
  assertions. Add stable test ids when touching markup or tests; migrate
  existing selectors as those tests change, not in unrelated rewrites.
- E2E specs must page windowed lists such as room select until the target row is
  visible before clicking it; a hidden row times out and does not scroll into
  view.

## Handoffs and escalation

Use a git-ignored handoff under `.tmp/handoffs/`, named by issue or PR number
and topic (for example `.tmp/handoffs/issue-<n>-<topic>.md`), to split a large
task across sessions, get a second opinion, or record an environment blocker.
Never put handoffs under `docs/` or in a commit; report the path. Include the
failing command or CI step, branch/base and working-tree context (do not
require or record commit SHAs; rebase and squash make them stale), tool and
browser versions, reproducible commands, exits, observed versus expected values,
log paths, ruled-out hypotheses, and the question. No secrets or stale GitHub
state. Advice is a hypothesis; re-run checks. It does not replace local
verification. On large tasks, tell the owner when old `.tmp/` files pile up and
suggest cleanup.

## Environment and permissions

- Node and npm are pinned through Volta and `package.json`; keep one lockfile. Do
  not run installs, updates, browser downloads, or OS installs without separate
  authorization; dependencies and browsers are owner-installed. Do not edit the
  sandbox launchers; browser cache paths, Firefox sandbox blockers,
  scratch/worktree rules, and stuck-process handling are in
  `docs/verification.md#browser-cache-and-sandbox`.
- When sandbox Chromium crashes its GPU process before launch, run local
  Playwright checks with a temporary config that adds `--no-sandbox
--use-gl=swiftshader --enable-unsafe-swiftshader`; remove the config after the
  run and never commit it or weaken assertions.
- Auto-stage only related changes. Final reports separate changes, deliberate
  behavior changes, checks run, artifacts, pending work, and limitations.

## GitHub state and updates

- Read issues and PRs directly from GitHub; local copies go stale. Public
  unauthenticated API reads work (`curl -sS
https://api.github.com/repos/ratatwiskr/toybox-tanks/pulls/<n>`, `/issues/<n>`,
  or `/issues/<n>`); use `git` for local history. Do not create
  `docs/handoffs/current-issue.md`, `current-pr.md`, or similar dumps. Never infer
  merge state from a branch name or commit graph alone; query the PR and check CI
  on its current head. `gh` and tokens are unavailable, so GitHub writes fail;
  never claim a write succeeded.
- Keep the active PR description in a git-ignored `.tmp/github/pr-<n>.md` file
  for the owner. Name every `.tmp/github/` file by PR or issue number, such as
  `pr-<n>.md` or `issue-<n>.md`; never use bare topic names. Write proposed
  GitHub updates there, report the path, and keep drafts out of commits.
  Non-tracked drafts need frontmatter with `updated: YYYY-MM-DD HH:MM:SS TZ` and
  `branch: <current-branch>` (plus PR/issue id when relevant). When old files
  pile up in `.tmp/github/` or `.tmp/`, call it out to the owner and suggest
  cleanup.

## Deferred work and roadmap #49

`docs/backlog.md` lists deferred features; do not start it without a separate
assignment. Cork, enemy kinds, mines, audio, horde mode, chassis, revive, and
campaign rooms are implemented scope, not deferred migration work. Supplied
artwork stays untouched; never adjust gameplay geometry to fit it.

Roadmap decisions apply only to issues under
[#49](https://github.com/ratatwiskr/toybox-tanks/issues/49); see that issue for
full decisions, constraints, and rejected prototypes.

- #54 is completed baseline history; the default ruleset is ADR 0006. No
  wall-slam damage and no Pogo/bouncing-betty state machine until an issue adopts
  it.
- No progress persistence; room select stays free. Formal browser accessibility
  compliance is not a goal; readability and game feel win, and existing control
  rules still apply.
- Ideas from other agents' prototypes are not adopted unless an issue says so.
