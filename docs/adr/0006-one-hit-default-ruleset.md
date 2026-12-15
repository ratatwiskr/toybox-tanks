# ADR 0006: One-hit default ruleset (#83 PR 3)

Date: 2026-12-15
Status: Accepted

## Decision

The default gameplay ruleset is the issue #83 PR 3 combat pivot: 1 HP for players and all enemy kinds; lethal teammate fire; a 2-shell magazine with 0.35 s gap and 1.1 s per-shell recharge; pivot movement/shell speeds as configured in `src/config.ts` and `src/sim/kinds.ts`; no post-hit invulnerability; no 4-active-shell cap; shared retry including one survivor; and defeat winning a same-step final trade. The pre-pivot ruleset remains on `main` and in git/history for the owner's A/B comparison; this branch is the rollout.

This supersedes the conflicting product-invariant text in `AGENTS.md` that preserved three HP per room, invulnerability/original invulnerable-tank contact behavior, default shell limits/cooldown as fixed invariants, and the "Bruiser configured HP not retuned by roadmap #49" / "#54 owns tuning" guardrails. It does not supersede ADR 0002's cork gameplay contract (three-hit cork, absorbs qualifying contacts, no reflection); ADR 0005 already superseded only ADR 0002's procedural-only cork presentation decision.

## Scope and limits

- One code path; no playtest toggle/preset. Room balance is not retuned by this decision.
- Ordinary shells still get one permanent-wall bounce and existing collision/ownership rules remain unless listed above.
- Details and verification evidence live in issue/PR #83; do not duplicate tuning tables here.

## Consequences

- Tests, HUD, and e2e flows follow the 1 HP/magazine/shared-retry ruleset.
- Future tuning changes require an explicit issue/slice; do not restore pre-pivot branches by cleanup.
