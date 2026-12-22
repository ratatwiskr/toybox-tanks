# ADR 0010: Status corrections and source pointers for earlier ADRs

Date: 2026-12-22
Status: Accepted

Related: ADR 0001 (visual gate pending), ADR 0002 (destructible cork), ADR
0004 (asset integration approach), ADR 0005 (SVG walls and cork), ADR 0006
(one-hit ruleset), ADR 0007 (chassis, mines, and arcs), ADR 0008 (shared
revive), ADR 0009 (Bulwark bumper). See `docs/README.md` for the documentation
map and source-of-truth lookup.

## Decision

Accepted ADRs stay as written. Do not rewrite their historical status notes or
lineage claims. Record later decisions and factual corrections in a new ADR that
links the earlier record, as this one does. This record clarifies stale status
and lineage notes in earlier ADRs without changing their gameplay or design
decisions.

## Clarifications

- **ADR 0004 (asset integration):** Its "Proposed" status, the note that the
  screenshot catalogue only captures candidates, and the statement that Gate E
  and baselines are not complete describe the 2026-11-10 checkpoint. Asset work
  continued under issue #58: the floor, walls and cork (ADR 0005), tanks and
  turrets, and shell/mine/pom/effect artwork are integrated with procedural
  fallback where applicable. Current asset loading lives in `src/render/`; the
  asset manifest is the source for the current asset set. The
  `docs/asset-integration-plan.md` plan document was deleted after its work was
  superseded; its content remains in git history, and further artwork adoption
  is deferred in `docs/backlog.md`.
- **ADR 0002 and ADR 0004 references to `docs/asset-integration-plan.md`:** That
  document no longer exists. Use `src/render/`, ADR 0005, and
  `docs/history/issue-58-art-svgs-2026-11.md` / `issue-58-a4-svg-effects-2026-12.md`
  for current artwork status. ADR 0002's cork gameplay contract remains in force.
- **ADR 0006 and ADR 0007 ruleset lineage:** The statements that pre-pivot and
  PR 3 rulesets "remain on `main`" were true while those branches rolled out.
  Current `main` contains the default one-hit ruleset (ADR 0006) plus the
  chassis (ADR 0007), shared revive (ADR 0008), and Bulwark (ADR 0009) rules.
  Use git history, closed issues, and PRs for A/B comparison. Tuning values and
  loadouts live in `src/config.ts` and `src/sim/chassis.ts`.
- **ADR 0007, ADR 0008, and ADR 0009 references to `docs/plans/`:** The
  `pr4-striker-mortar`, `pr5-shared-revive`, and `pr6-bulwark` plan folders were
  completed and deleted. Rationale remains in closed issue #83, the associated
  PRs, `docs/history/`, and git history. Old plan notes are not task queues.
- **ADR 0008 room note:** `Second Chance` remains in the campaign, but current
  rooms, arenas, and order live in `src/sim/maps.ts`.
- **ADR 0001 visual gate:** The gate remains pending. The development catalogue
  in `docs/visual-catalogue/current/` is overwriteable evidence, not an approved
  regression expectation. For visual-relevant changes on a branch, keep
  `tests/visual/catalogue-support.ts` current and remind the owner to extract a
  new screenshot baseline with `npm run capture:visual:baseline`.

## Consequences

- Older ADRs keep their historical wording and valid stable links to this index
  through `docs/README.md`.
- New decisions or status corrections use a new ADR and link the affected
  records instead of editing them.
- Guidance and docs point to current source files for volatile facts instead of
  repeating counts or tuning values.
