# Verification

This document records how the project is verified, what each command proves, and
which checks stay manual. Run commands from the repository root. Exact script
definitions and step order live in `package.json`.

Contents: [Full gate](#full-gate) · [Focused self-validation](#focused-self-validation) ·
[TypeScript and lint](#typescript-and-lint) ·
[Unit tests and coverage](#unit-tests-and-coverage) · [Map validation](#map-validation) ·
[Test build and bridge](#test-build-and-bridge) · [Browser suites](#browser-suites) ·
[Test-writing and guardrail rules](#test-writing-and-guardrail-rules) ·
[Browser cache and sandbox](#browser-cache-and-sandbox) ·
[Visual approval gate](#visual-approval-gate) ·
[Manual and hardware checks](#manual-and-hardware-checks) · [CI](#ci)

## Full gate

```sh
npm run verify
```

`verify` runs the full sequential gate, including map validation, coverage, e2e,
candidate screenshot capture, and release checks. `verify:fast` runs format,
lint, typecheck, and unit tests; it does not run `maps:check`, coverage, or
browsers. CI runs the full gate plus `npm run test:browsers`.

For local self-validation, run `verify:fast` plus only the affected browser spec
or test name. Defer the full e2e and `verify` suites to CI unless the task needs
full local browser evidence; state clearly which checks were not run.

## Focused self-validation

Use the smallest check at the lowest layer that covers the change. Run browser
specs sequentially. Do not run the full `test:e2e` suite after every edit; it is
the CI gate.

| Changed area                              | First local checks                                                                                                                          |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------- |
| Simulation, presentation, or shared rules | `npm run verify:fast`; use one Vitest file while iterating                                                                                  |
| Maps or spawn data                        | `npm run maps:check` plus the affected unit tests                                                                                           |
| Menu state, dialog, or fullscreen sizing  | matching `tests/e2e/menu-layout.spec.ts` test with `-g`, plus the focused fullscreen spec when relevant                                     |
| Touch layout or input                     | matching test in `tests/e2e/mobile.spec.ts` or `tests/e2e/mobile-layout.spec.ts` with `-g`                                                  |
| Level-list navigation or reachability     | matching `tests/e2e/smoke.spec.ts` test; run `tests/e2e/level-reachability.spec.ts` only when reachability, scrolling, or map order changes |
| Release artifact or page bootstrap        | build the affected artifact and run the matching `tests/release/*.spec.ts` file                                                             |
| Visual change                             | selected read-only comparison in `docs/development-workflow.md`, then inspect actuals and diffs                                             |

Examples:

```sh
npx playwright test --project=chromium tests/e2e/menu-layout.spec.ts -g "tanks-restart-confirm"
npx playwright test --project=chromium tests/e2e/mobile.spec.ts -g "portrait stays playable"
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npm run test:e2e:smoke
```

`test:e2e:smoke` is a quick sanity subset, not a replacement for the affected
spec. Leave the full `test:e2e`, `test:release`, `verify`, and `test:browsers`
run to CI unless full local evidence is needed.

## TypeScript and lint

`npm run typecheck` checks every focused TypeScript project (`tsconfig.*.json`):
browser application source, the DOM/Node-free simulation project, tooling,
unit/architecture tests, e2e/visual/release specs, and guardrail fixtures.

`npm run lint` runs ESLint with zero allowed warnings. The config uses
type-checked strict rules, forbids `any`/unsafe operations/non-null
assertions/inline config, and applies simulation-only restrictions to
`src/config.ts` and `src/sim/**`.

`tests/architecture/guardrails.test.ts` starts ESLint programmatically with
`ignore: false` and lints a positive fixture that must have zero messages and one
negative fixture per violation, asserting the exact rule ID and exactly one
violation per negative fixture. This proves the guardrail rejects the intended
mistake, not merely that some error occurred. Rule IDs are listed in
`docs/architecture.md#guardrails`.

## Unit tests and coverage

`npm run test:unit` runs Vitest over `tests/unit/**` and `tests/architecture/**`.
`passWithNoTests` is false, so an empty suite fails.

`npm run test:coverage` covers only `src/config.ts` and `src/sim/**` with
thresholds defined in the coverage configuration. Coverage is a floor, not proof.
Collision, outcome, and determinism invariants have named tests regardless of
percentage. Gamepad and test-bridge code are covered by named unit tests but are
outside the simulation coverage include set; do not lower or broaden the
simulation thresholds to include them.

## Map validation

`npm run maps:check` loads `MAPS` through Vite SSR, runs the same validator used
at boot, and prints each room's and horde arena's errors, warnings, and an ASCII
authoring view. The report marks unreachable cells and enemies with spawn
line-of-sight. Rule details, symbol set, spawn buffer, and arena checks live in
`src/sim/maps.ts` and its tests. It exits `1` when any map has errors and does not
import DOM or renderer code.

## Test build and bridge

The deterministic bridge exists only in the dedicated test build:

```sh
npm run dev:test    # Vite dev server with the test build flag
npm run build:test  # test bundle in dist-test/
```

`vite.config.ts` replaces the compile-time `__TEST_BUILD__` constant for the test
mode. `src/main.ts` installs `window.__TOYBOX_TEST__` only under that constant. A
`?test=1` query parameter cannot enable the bridge in `dist/` or `dist-single/`;
both release suites assert its runtime absence in addition to the source/bundle
check.

The bridge API and scenario names are typed in `src/test-bridge.ts`:

- `loadScenario(name, options?)` loads a validated scenario fixture.
- `advanceTicks(count, { commands?, sampleInput? })` steps bounded ticks
  synchronously. `commands` and `sampleInput` are mutually exclusive;
  `sampleInput` reads the real keyboard/gamepad adapters once per tick.
- `snapshot()` returns copied gameplay state including room/state/time/ticks,
  entities, effects, and recent events. It never exposes the mutable world.
- `setTheme(id)` waits for the host to prepare and apply a style, then returns a
  copied snapshot. Catalogue capture calls it before loading a scene so theme
  scenes render the requested style.
- `setVisualOptions(options)` forwards partial presentation switches (shell
  trails, halo guides) to the host for catalogue and test scenes; it never
  changes world state or snapshots.
- `events()`, `render()`, and `clearInput()` support event assertions, explicit
  drawing, and input reset between scenarios.

Calling `loadScenario` or `advanceTicks` takes the simulation clock: RAF still
renders and updates the HUD, but no real-time stepping can race manual ticks.
Tests that do not use the bridge keep ordinary RAF simulation, which the
real-time smoke suite exercises.

## Browser suites

The sandbox launchers set
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` and mount it
read-only unless `PLAYWRIGHT_ACCESS=write`; commands run through a launcher
inherit that path. For raw Playwright commands or commands run outside a
launcher, use the same path:

```sh
PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright" npm run test:e2e
```

Install browsers outside the sandbox with the repository's pinned Playwright
version; matching browser revisions are required. The three visual workflow
commands use `TOYBOX_BROWSER_CACHE` when set, otherwise
`PLAYWRIGHT_BROWSERS_PATH`, otherwise `$HOME/.cache/toybox-tanks-playwright`;
inside the sandbox launchers they inherit that same dedicated cache.

- `test:e2e` — full Chromium browser gate against the test-mode Vite dev
  server; CI runs it. Local work should use focused spec/test selections from
  Focused self-validation. Covers page load, canvas paint, real keyboard co-op
  through level select, launching campaign rooms, level select from pause,
  movement read from the debug panel, pause and retry, solo mode, unexpected
  console/page errors, bridge scenarios and manual ticks, real keyboard sampling
  during explicit ticks, mobile layout, and the synthetic-gamepad flow.
- `test:e2e:smoke` — the `@smoke`-tagged subset for quick iteration; it covers
  page boot, menu focus, keyboard co-op movement and pause/retry, options and
  sound, solo and horde launch, HUD pips, native touch zones, synthetic gamepad
  menu navigation, and fullscreen fallback. It is not a replacement for the full
  `test:e2e` gate.
- `test:visual` — unapproved candidate screenshot capture in
  `test-results/visual-candidates/`. It does not compare against committed
  snapshots and does not claim aesthetic approval. The development comparison
  (`test:visual:compare`) is separate and opt-in; its scenes come from
  `tests/visual/catalogue-support.ts` and it is not part of `verify`.
- `test:release` — rebuilds releases, serves `dist/` through Vite preview, and
  opens `dist-single/index.html` through `file://` in Chromium. Each artifact
  runs a normal smoke test plus a `?test=1` check proving
  `window.__TOYBOX_TEST__` is absent. The hosted build also runs the release
  journey: co-op, pause, reload, solo, the `?test=1` check, page/console errors,
  and every same-origin asset requested (status, non-empty body, content type).
  Because `test:release` is part of `verify`, this journey runs on every pull
  request before merge.
- `test:browsers` — hosted release smoke in Chromium, Firefox, and WebKit.
- `test:pages` — post-deploy smoke of the published GitHub Pages site. It needs
  `PAGES_BASE_URL` and `PAGES_EXPECTED_SHA`, runs only in the `pages-smoke` job
  after `main` deploys, and is not part of `verify`. See `docs/pages.md`.

Playwright artifacts use namespaced output directories so unapproved candidates
survive later suites. CI uploads the whole `test-results/` tree.

### Local browser limitations

- Chromium passes the e2e and release suites.
- WebKit passes the e2e suite, including the synthetic-gamepad flow. WebKit
  throttles `requestAnimationFrame` under Playwright, so specs wait on real frames
  rather than fixed sleeps when the adapter must observe a neutral sample or a
  Start release.
- Firefox passes locally when the sandbox permits browser namespaces. Earlier
  sessions failed before page launch with
  `Sandbox: CanCreateUserNamespace() unshare(CLONE_NEWPID): EPERM` /
  `Could not find profile folder.` That failure is an environment blocker and is
  never reported as a pass. CI runs Firefox on a normal runner.

Automated WebKit is not physical Safari/iOS verification. Synthetic gamepad tests
are not physical controller verification.

## Test-writing and guardrail rules

- For behavior-asserting tests, use TDD: write the smallest test at the lowest
  layer that can catch the bug, see it fail for the expected reason, then change
  production code. Prefer unit/sim/contract tests; keep e2e for real browser,
  input, and layout integration. Avoid brittle tests.
- No `any`, broad casts, unchecked non-null assertions, ignored type errors,
  ESLint disables, broad excludes, weakened or deleted tests/assertions, weakened
  coverage, or disabled checks. Add the tests an issue lists and explain any
  narrow exception for review.
- Never silently change validation scripts, CI, guardrail configuration,
  dependencies, lockfiles, or formal regression references; get specific
  approval. Development-catalogue updates must be reported, not described as
  aesthetic approval.
- Test critical collisions, hit assignment, simultaneous deaths, map errors,
  reset independence, and reproducible sequences; coverage alone is insufficient.
  Use real keyboard/realtime smoke plus controlled stepping. A Canvas tank is not
  a DOM node; use structured state for mechanics and images for visuals.
- `test:e2e` runs Chromium only; Firefox/WebKit need an explicit `--project`, and
  `test:browsers` covers only the hosted release spec. Local e2e at default
  parallelism (CI uses one worker) can fail a different timing-sensitive spec
  each run; reproduce that spec alone. A pass in isolation does not clear a
  suite failure: reproduce with the same spec order and `--workers=1`. Do not add
  retries or weaken assertions.
- Browser tests select app elements with `data-testid` through `getByTestId`.
  Keep role/name and text queries for accessibility, labels, and focus checks.
  Do not add CSS class, layout id, or arbitrary `data-*` selectors. Add stable
  test ids to markup when touching it; migrate existing selectors as those tests
  change, not in unrelated rewrites.
- `format:check` covers tracked docs too; run `npx prettier --write <file>` after
  editing markdown.

## Browser cache and sandbox

The sandbox launchers (`_start_opencode_with_nono.sh`,
`_start_freebuff_with_nono.sh`) set
`PLAYWRIGHT_BROWSERS_PATH="$HOME/.cache/toybox-tanks-playwright"` and mount it
read-only unless `PLAYWRIGHT_ACCESS=write`; do not edit them. Raw Playwright
commands run through a launcher inherit that path; commands run outside a
launcher (or from a temp worktree) must set it explicitly. Install browsers
outside the sandbox. The three visual workflow commands use
`TOYBOX_BROWSER_CACHE` when set, otherwise `PLAYWRIGHT_BROWSERS_PATH`, otherwise
`$HOME/.cache/toybox-tanks-playwright`.

- Keep browser/server work bounded on loopback and respect sandbox restrictions.
  Put scratch scripts in `.tmp/` (git-ignored) or `$TMPDIR`, not `/tmp` or
  `$HOME/.cache`, and clean them up. Prefer one branch in the main repo; do not
  create worktrees unless asked. If a temp worktree is unavoidable, confirm tool
  resolution there; do not install dependencies there.
- Stop a stuck Playwright webServer process by exact PID, not broad `pkill -9`
  patterns. Local Firefox may fail before launch with
  `Sandbox: CanCreateUserNamespace() unshare(CLONE_NEWPID): EPERM` and
  `Could not find profile folder.` Report the blocker; do not weaken the sandbox.

## Visual approval gate

The visual regression gate is **pending**. `test:visual` captures candidate
scenes for human review but no baselines are approved, so no formal reference
comparison runs. See `docs/adr/0001-visual-gate-pending.md`. Do not auto-approve
snapshots, commit generated baselines, or describe candidate capture as an
approved visual suite.

Separately, `npm run test:visual:compare` compares fresh actuals against the
overwriteable checkpoint in `docs/visual-catalogue/current/`. It is not part of
`verify` or CI and does not constitute the pending approval gate. See
`docs/development-workflow.md` for capture, comparison, and report commands.

### Screenshot-baseline reminder

When a branch contains visual-relevant changes, keep the shared scene registry
in `tests/visual/catalogue-support.ts` up to date: add or adjust scenes for new
states, effects, interactions, map situations, and layouts. Always remind the
owner to extract a new screenshot baseline with
`npm run capture:visual:baseline` after comparing and reviewing the changes, and
state that reminder in the final report and PR description.

## Manual and hardware checks

Automated suites cover simulation, DOM/UI, and browser smoke only. These checks
remain **owner/NOT RUN** by agents and need real hardware or a real device:

- physical gamepads in co-op, including Start and secondary-button timing,
  rebinding capture, trigger thresholds, neutral re-arm after closing the
  controls screen, disconnect/reconnect, and P1↔P2 pad swap;
- phone/tablet touch feel for Mortar hold-to-range, hidden mine buttons, and
  Bulwark hull-facing bumper control;
- shared-keyboard rollover with both players, including remapped keys and
  keyboard Mortar cancel;
- real Safari/iOS behavior (automated WebKit is not a device check);
- legibility in live rooms of overlapping arc markers, blast rings, cooldown
  rings, revives, and shells;
- audible mix balance, whistle lead timing, telegraph clarity, and overlapping
  blasts;
- deflection/cooldown cadence feel and whether bumper arc or timing needs tuning;
- Decoy speed, lure priority feel, dodging a fired enemy shell into an ally, and
  the Tanks layout at compact sizes.

Synthetic gamepads and scripted touch do not substitute for these. Record results
against the branch and working-tree context rather than a commit SHA (rebase and
squash make SHAs stale); do not mark checks pass from automated runs.

## CI

`.github/workflows/verify.yml` runs on pushes to `main` and on pull requests:
clean checkout, pinned Node with npm cache, `npm ci`, Playwright browser install,
`npm run verify` (includes `maps:check`), `npm run test:browsers`, and upload of
`playwright-report/` and `test-results/` on every outcome. Exact versions and step
order live in the workflow and lockfile.

On pushes to `main` only, the workflow then deploys the verified `dist/` to
GitHub Pages and runs `npm run test:pages` against the published site. That job
runs after merge, so a failure there reports a broken live site but cannot block
the merge. Anything that must stop a bad change from reaching `main` has to run
in `verify` on the pull request, which is why the release journey lives in
`test:release`.

Retries remain at zero. Browser installation or sandbox failures are environment
blockers, not passes. The workflow file alone does not enable branch protection or
required status checks; those are repository settings requiring owner action.
