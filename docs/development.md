# Development

For how the code is organised, read [architecture](architecture.md). For how to propose a change, read [CONTRIBUTING.md](../CONTRIBUTING.md).

## Set up

You need Node 24 or newer and pnpm.

```sh
pnpm install
pnpm dev
```

`pnpm dev` runs the API on port 4317 and the web app with live reload on `http://localhost:5173`. Use a separate data folder so that you do not touch your own sessions:

```sh
HUSTINGS_HOME=/tmp/hustings-dev pnpm dev
```

## Commands

| Command | What it does |
| --- | --- |
| `pnpm check` | Types, lint, tests and build. Run it before you open a pull request |
| `pnpm typecheck` | Type checks all packages and the web app |
| `pnpm lint` | ESLint, then a formatting check |
| `pnpm format` | Formats the repository |
| `pnpm test` | Unit and integration tests |
| `pnpm test packages/core` | Only tests whose path contains this text |
| `pnpm test:e2e` | Browser and accessibility tests, on their own port and data folder. Run `pnpm build` first |
| `pnpm evals` | Engine scenarios. See [evaluation](evaluation.md) |
| `pnpm examples` | Rebuilds the recorded examples. `pnpm examples pricing` rebuilds one |
| `pnpm build` | Writes a standalone build to `dist/` |
| `node scripts/notices.ts` | Regenerates [`THIRD_PARTY_NOTICES.md`](../THIRD_PARTY_NOTICES.md) after a dependency change |

The browser tests need Chromium once: `pnpm exec playwright install chromium`.

## Rules in the code

**TypeScript runs without a build step.** Node removes the types and runs the rest. So:

- import local files with their `.ts` extension
- use `import type` for types
- do not use enums, namespaces, parameter properties or other syntax that needs compiling

**Decision logic lives in `packages/core`.** It has no I/O, clock or unseeded randomness. If the server, CLI or web app needs a rule, put it in core and import it.

**Models do no arithmetic.** Compute numbers in code, test them, and document the formula in [scoring](scoring.md).

**Events are append-only.** Do not change what an existing event means. Old sessions must still load.

**Database migrations are append-only.** Add to the end of `MIGRATIONS`.

**Brand text comes from [`brand.ts`](../packages/core/src/brand.ts).**

## Tests

Tests never call a model or the internet. Providers are tested against simulated responses, and sessions run on prepared answers.

- Unit tests sit beside the code as `*.test.ts`. Tests about the repository as a whole are in [`tests/unit`](../tests/unit).
- Browser tests are in [`tests/e2e`](../tests/e2e) and include automated accessibility checks.
- [`tests/unit/repo.test.ts`](../tests/unit/repo.test.ts) checks the library, examples, skill, links between Markdown files, and that no keys are committed.

If you change a prompt, also check what it must *not* contain. The tests make sure that names, other answers and your preference do not leak.

## Continuous integration

After a visible change, run `node scripts/screenshots.ts` to retake the images in the docs, and add `--replay` to rebuild the README animation (needs `ffmpeg`). Both photograph the built app, so run `pnpm build` first.

GitHub Actions runs types, lint, tests, the build and the generated-file check on Linux and macOS with Node 24 and 26, then browser tests on Linux. It fails if `pnpm examples` or `pnpm evals` would change a committed file.

## Prepare a release

1. Update the version in `package.json` and `apps/server/src/index.ts`.
2. Update [`CHANGELOG.md`](../CHANGELOG.md).
3. Run `pnpm check`, `pnpm test:e2e`, `pnpm examples` and `pnpm evals`.
4. Run `node scripts/notices.ts` if dependencies changed.
5. Install from a clean checkout and run `pnpm run doctor`.
