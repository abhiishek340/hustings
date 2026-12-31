# Decisions

Short records, newest last. Research-driven choices are in [docs/research/architectural-decisions.md](docs/research/architectural-decisions.md).

1. **Name: Hustings, not Quorum** (2026-12-31). An existing multi-AI deliberation package already installs a `quorum` command, and several others share the name and category. Hustings comes from Old Norse *hús-þing*, a house assembly a leader held with their own advisors. Package names were free when checked; trademark registers were not searched. All branding is in `packages/core/src/brand.ts`. Evidence: [docs/research/naming.md](docs/research/naming.md).
2. **TypeScript 6, not 7.** `typescript-eslint` does not support 7 yet.
3. **Scores do not use peer review as weights.** Standings are shown and passed to the chairman. Weighting votes by them would let a reviewing bias decide the result unseen.
4. **Examples use only fictional archetypes.** We do not write invented opinions under a real person's name.
5. **62 advisors, not 100.** Each must see a decision differently from the rest. More would have been padding.
6. **Outcomes are append-only.** The original recommendation is copied when a decision is recorded and cannot be edited.
7. **Loopback only.** There is no option to listen on other interfaces, because there is no login.
8. **No audio recap.** It was optional, and would add a provider and a consent question for little value in a first release.
