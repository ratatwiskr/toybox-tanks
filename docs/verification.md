# Verification

This document records how the project is verified, what each command proves, and which
gates remain open. Run commands from the repository root.

## Full gate

```sh
npm run verify
```

`verify` runs, in order:

1. `format:check`
2. `lint`
3. `typecheck`
4. `maps:check`
5. `test:coverage`
6. `test:e2e`
7. `test:visual` (candidate capture only; see below)
8. `test:release`

`verify:fast` runs format, lint, typecheck, and unit tests; it does not run
`maps:check`, coverage, or browsers. CI runs the full gate plus
`npm run test:browsers`.

## TypeScript

`npm run typecheck` checks every focused project:

| Project                  | Scope                                                                        |
| ------------------------ | ---------------------------------------------------------------------------- |
| `tsconfig.app.json`      | Browser application source.                                                  |
| `tsconfig.sim.json`      | `src/config.ts` and `src/sim/**`, DOM- and Node-free.                        |
| `tsconfig.tooling.json`  | Vite, Vitest, Playwright configuration, and `scripts/maps-check.ts`.         |
| `tsconfig.unit.json`     | Unit and architecture tests (includes `DOM` for the renderer contract test). |
| `tsconfig.e2e.json`      | E2E, visual, and release specs.                                              |
| `tsconfig.fixtures.json` | Guardrail fixtures (compiled, never bundled).                                |

## Lint and guardrails

`npm run lint` runs ESLint with `--max-warnings 0`. The config uses type-checked strict
rules, forbids `any`/unsafe operations/non-null assertions/inline config, and applies
simulation-only restrictions to `src/config.ts` and `src/sim/**`.

`tests/architecture/guardrails.test.ts` starts ESLint programmatically with
`ignore: false` and lints:

- a positive fixture that must have zero messages;
- one negative fixture per violation, asserting the exact rule ID:
  - prohibited import → `no-restricted-imports`
  - restricted global → `no-restricted-globals`
  - explicit `any` → `@typescript-eslint/no-explicit-any`
  - unhandled union variant → `@typescript-eslint/switch-exhaustiveness-check`

The test also asserts exactly one violation per negative fixture. This proves the
guardrail rejects the intended mistake, not merely that some error occurred.

## Unit tests and coverage

`npm run test:unit` runs Vitest over `tests/unit/**` and `tests/architecture/**`.
`passWithNoTests` is false, so an empty suite fails.

`npm run test:coverage` covers only `src/config.ts` and `src/sim/**` with thresholds:

- statements, lines, functions: 85%
- branches: 80%

Coverage is a floor, not proof. Collision, outcome, and determinism invariants have named
tests regardless of percentage. Gamepad and test-bridge code are covered by named unit
tests but are outside the simulation coverage include set; do not lower or broaden the
simulation thresholds to include them.

## Map validation

`npm run maps:check` loads `MAPS` through Vite SSR, runs the same
`validateCampaign` validator used at boot, and prints each room's errors,
warnings, and an ASCII authoring view. `x` marks cells unreachable after cork
clearing; `!` marks enemies with spawn line-of-sight. The spawn buffer is three
Chebyshev tiles. An enemy unreachable with intact cork treated as solid is an
error. It exits `1` when any room has errors and does not import DOM or renderer
code.

## Test build and test bridge

The deterministic bridge exists only in the dedicated test build:

```sh
npm run dev:test    # Vite dev server with __TEST_BUILD__ = true
npm run build:test  # test bundle in dist-test/
```

`vite.config.ts` replaces the compile-time `__TEST_BUILD__` constant with `mode === 'test'`.
`src/main.ts` installs `window.__TOYBOX_TEST__` only under that constant. A `?test=1`
query parameter cannot enable the bridge in `dist/` or `dist-single/`; both release suites
assert its runtime absence in addition to the source/bundle check.

The bridge API is typed in `src/test-bridge.ts`:

- `loadScenario(name, options?)` loads a validated `menu`, `level-select`, `coop`, `solo`,
  `room`, `active-shot`, `disabled-player`, `revive-progress`, `revive-protected`, `paused`,
  `cleared`, `defeat`, `completed`, `error`, `tanks`, `mine-chain`, `mortar-charge`,
  `bulwark-deflect`, or `bulwark-cooldown` fixture. `level-select` asks the host to open
  the level-select overlay for the requested mode.
- `advanceTicks(count, { commands?, sampleInput? })` steps bounded ticks synchronously.
  `commands` and `sampleInput` are mutually exclusive; `sampleInput` reads the real
  keyboard/gamepad adapters once per tick.
- `snapshot()` returns copied gameplay state including room/state/time/ticks, entities,
  effects, and recent events. It never exposes the mutable world.
- `events()`, `render()`, and `clearInput()` support event assertions, explicit drawing,
  and input reset between scenarios.

Calling `loadScenario` or `advanceTicks` takes the simulation clock: RAF still renders and
updates the HUD, but no real-time stepping can race manual ticks. Tests that do not use the
bridge keep ordinary RAF simulation, which the real-time smoke suite exercises.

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

- `test:e2e` — Chromium against the test-mode Vite dev server. Covers page load, canvas
  paint, keyboard-started co-op through the level-select overlay, launching a non-default
  campaign room, reopening level select from the pause overlay, real `d` key movement read
  from the debug panel, Escape pause/resume, retry/restart, solo mode, and unexpected
  console/page errors. It also runs bridge scenario/manual-tick tests, real keyboard
  sampling during explicit ticks, and the synthetic-gamepad flow (move, aim, fire,
  pause/resume via Start, disconnect cleanup).
- `test:e2e:smoke` — the `@smoke`-tagged subset: real-time menu/co-op movement, pause and
  retry, solo room launch, and HUD pip readiness. Use it while iterating; it is not a replacement for
  the full `test:e2e` gate.
- `test:visual` — captures ten scenes under `test-results/visual-candidates/`: menu,
  co-op gameplay, active shot, disabled player, pause, clear, defeat, completion, resized
  gameplay, and level select. It does **not** compare against committed snapshots and does
  **not** claim aesthetic approval. `test:visual:compare` is the separate opt-in development
  comparison against `docs/visual-catalogue/current/`, which includes a `ui-level-select`
  full-frame scene plus Bulwark scenes (`bulwark-ready`, `bulwark-deflect`,
  `bulwark-cooldown`, `ui-hud-bulwark`, `touch-landscape-bulwark`); it is not part of
  `verify`.
- `test:release` — rebuilds both releases, serves `dist/` through Vite preview, and opens
  `dist-single/index.html` through `file://` in Chromium. Each artifact runs a normal smoke
  test plus a `?test=1` check proving `window.__TOYBOX_TEST__` is absent. The hosted build
  also runs `tests/release/journey.spec.ts` (Chromium only): co-op, pause, a reload, solo,
  and the `?test=1` check on one page, failing on page errors, console errors, and 4xx/5xx
  responses, then fetching every same-origin asset the page requested and requiring HTTP 200,
  a non-empty body, and a matching content type for JavaScript, CSS, and audio files.
  Requests the browser cancels on navigation are not errors. Because `test:release` is part
  of `verify`, this journey runs on every pull request before merge.
- `test:browsers` — hosted release smoke in Chromium, Firefox, and WebKit.
- `test:pages` — post-deploy smoke of the published GitHub Pages site. It needs
  `PAGES_BASE_URL` and `PAGES_EXPECTED_SHA`, so it runs only in the `pages-smoke` job after
  `main` is deployed and is not part of `verify`. It polls `deployed-commit.txt` until the
  expected commit is served, then runs co-op, solo, and `?test=1` on separate fresh pages
  without navigating away from a running game, and checks every requested same-origin asset
  the same way as `journey.spec.ts`. It does not verify audible playback or browsers other
  than Chromium.

Playwright artifacts use namespaced output directories (`test-results/e2e` and
`test-results/release`) so the unapproved candidates in `test-results/visual-candidates/`
survive later suites. CI uploads the whole `test-results/` tree.

### Local browser limitations

- Chromium: passes the e2e and release suites.
- WebKit: passes the e2e suite, including the synthetic-gamepad flow. WebKit throttles
  `requestAnimationFrame` under Playwright, so specs wait on real frames rather than fixed
  sleeps when the adapter must observe a neutral sample or a Start release.
- Firefox: passes locally when the sandbox permits browser namespaces. Earlier
  sessions failed before page launch with
  `Sandbox: CanCreateUserNamespace() unshare(CLONE_NEWPID): EPERM` /
  `Could not find profile folder.` That failure is an environment blocker and is never
  reported as a pass. CI runs Firefox on a normal runner.

Automated WebKit is not physical Safari/iOS verification. Synthetic gamepad tests are not
physical controller verification.

## Visual approval gate

The visual regression gate is **pending**. `test:visual` captures ten candidate scenes
for human review but no baselines are approved, so no formal reference comparison runs.
See `docs/adr/0001-visual-gate-pending.md`. Do not auto-approve snapshots, commit generated
baselines, or describe candidate capture as an approved visual suite. Approval must cover
menu, level select, co-op gameplay, active shot, disabled player, pause, clear, defeat,
completion, and resized gameplay.

Separately, `npm run test:visual:compare` is an opt-in development check that compares
fresh actuals against the overwriteable checkpoint in `docs/visual-catalogue/current/`.
It is not part of `verify` or CI and does not constitute the pending approval gate. See
`docs/development-workflow.md` for capture, comparison and report commands.

## PR 4 manual and hardware checks (not run locally)

The automated suites cover simulation, DOM/UI and browser smoke only. These PR 4
checks remain **NOT RUN** by agents and need the owner on real hardware:

- two physical gamepads in co-op, including Start and secondary-button timing;
- phone/tablet touch feel for the Mortar hold-to-range gesture and hidden mine button;
- shared-keyboard rollover with two players;
- real Safari/iOS (automated WebKit is not a device check);
- legibility of overlapping arc markers, blast rings and cooldown rings in a live room.

Synthetic gamepads and scripted touch do not substitute for these. Record results
against the actual build SHA; do not mark them pass from automated runs.

## PR 6 manual and hardware checks (not run locally)

The Bulwark automation covers simulation rules, input routing, layout, and
screenshots only. These checks remain **NOT RUN** until the owner playtests:

- two physical gamepads and phone touch feel for hull-facing shield control;
- shared-keyboard rollover and real Safari/iOS behavior;
- live overlap legibility of the bumper arc, revives, Mortar rings, and shells;
- deflection/cooldown cadence feel and whether the 3.5 s cooldown or 90° arc
  needs tuning.

Do not mark these pass from automated runs.

## CI

`.github/workflows/verify.yml` runs on pushes to `main` and on pull requests:

1. clean checkout;
2. Node `24.22.2` with npm cache;
3. `npm ci`;
4. `npx playwright install --with-deps chromium firefox webkit`;
5. `npm run verify` (includes `maps:check`);
6. `npm run test:browsers`;
7. upload `playwright-report/` and `test-results/` on every outcome.

On pushes to `main` only, the workflow then deploys the verified `dist/` to GitHub Pages and
runs `npm run test:pages` against the published site. That job runs after the merge, so a
failure there reports a broken live site but cannot block the merge. Anything that must stop
a bad change from reaching `main` has to run in `verify` on the pull request, which is why
the release journey lives in `test:release`.

Retries remain at zero. Browser installation or sandbox failures are environment
blockers, not passes. The workflow file alone does not enable branch protection or
required status checks; those are repository settings requiring owner action.
