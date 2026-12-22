# Model-context build

Build a readable, silent, self-contained review artifact:

```sh
npm run build:context
```

Output: `dist-context/index.html`. This mode uses the existing single-file
plugin, disables JavaScript and CSS minification, and replaces the browser
playback module before bundling. The replacement imports no sound or music
assets and initializes neither HTML audio nor Web Audio. Existing audio controls
remain present but cannot enable playback.

Normal hosted, single-file, and test build modes retain their existing
configuration. No gameplay or simulation code is changed.

## Build integration

`npm run build` produces both release artifacts:

- `dist/` — the normal hosted release.
- `dist-context/` — the latest readable, silent, self-contained model-context artifact.

`npm run test:release` also builds the context artifact alongside the hosted and
single-file releases. `npm run build:single` remains a standalone single-file
build. `npm run build:context` remains available independently when only the
model-context artifact is needed.

`dist-context` is a model-facing convenience artifact. It is not a replacement
for the hosted release or the standalone playable single-file release.

## Agent review workspace

Open the context artifact with `?review=1`, or select **Agent review** in its
lower-right corner.

The workspace embeds:

- A compact product brief and non-negotiables.
- An architecture summary.
- Focused prompts for menu/onboarding, performance/scaling, enemies/maps, and
  reset/recovery.
- A build-time snapshot of selected TypeScript sources.
- Runtime diagnostics: FPS, recent frame time, worst recent frame, simulation
  steps, canvas size, DPR, room, state, shells, and enemies.
- Fields for observation, evidence, proposed minimal change, risks, validation
  plan, and confidence.
- Markdown and JSON report export.

The embedded sources are a snapshot, not live repository state. They do not prove
current branch, pull-request, CI, or deployment state. For source-level review,
use the embedded excerpts; for interaction and pacing, use the running game.

The review panel is included only in the context build. It observes gameplay
state and cannot mutate the world, input adapters, simulation, or rendering.

See `docs/verification.md` for the release checks that cover this artifact and
the exclusion of sound assets.
