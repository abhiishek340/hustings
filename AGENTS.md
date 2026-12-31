# Instructions for coding agents

Hustings is a local AI advisory council. A pure workflow engine in `packages/core` decides what happens. Models only supply opinions.

## Commands

```sh
pnpm install
pnpm check              # types, lint, tests, build
pnpm test packages/core # tests in one area
pnpm test:e2e           # browser tests; run pnpm build first
pnpm evals              # engine scenarios; rewrites evals/REPORT.md
pnpm examples           # rebuilds examples/sessions
```

Set `HUSTINGS_HOME` to a temporary folder whenever you run the app or CLI. The default folder holds the user's real sessions.

## Layout

- `packages/core`: schemas, events, state machine, acceptance gate, scoring. No I/O
- `packages/engine`: storage, service, prompts, providers, research, MCP
- `apps/server`, `apps/cli`, `apps/web`: thin layers over the two packages
- `advisors/profiles`, `councils`: library data, one JSON file each

More in [docs/architecture.md](docs/architecture.md).

## Invariants

1. **Domain logic lives only in core.** The server, CLI and web app import it. They never reimplement it.
2. **No model arithmetic.** Scores, ranks and limits are computed in code and tested.
3. **Events are append-only.** Do not edit or reinterpret an existing event or database migration.
4. **`step()` and the reducer are pure.** No clock, network or unseeded randomness.
5. **Every model answer goes through `acceptOutput`**, whichever executor produced it.
6. **Briefs do not leak.** Advisors never see the user's preference or other first answers. Reviewers never see names.
7. **Outside text is untrusted.** Wrap it with `untrusted()` in prompts.
8. **Keys are never stored, logged or returned.**
9. **Nothing is faked.** No invented quotes, sources, metrics or live results. Mark what was not verified.

## Code style

- Node runs the TypeScript directly. Use erasable syntax only: no enums, namespaces or parameter properties.
- Import local files with the `.ts` extension, and use `import type` for types.
- Brand names come from `packages/core/src/brand.ts`.
- Comments explain why, not what.

## Do not

- call a paid provider, or run `pnpm evals --live`, unless the user asks
- weaken or delete a test to make it pass
- edit generated files by hand: `examples/sessions`, `evals/REPORT.md`, `THIRD_PARTY_NOTICES.md`

If behaviour changes, update the matching page in `docs/`.
