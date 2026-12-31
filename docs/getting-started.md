# Getting started

This page takes you from a fresh checkout to a verdict in about five minutes. It starts with recorded examples, which need no account, then moves to Claude Code, then to an API provider.

You need [Node.js 24 or newer](https://nodejs.org/en/download) and [pnpm](https://pnpm.io/installation). See [installation](installation.md) for details.

## 1. Look at an example

```sh
git clone https://github.com/abhiishek340/hustings.git
cd hustings
pnpm install
pnpm demo
```

`pnpm demo` builds the web app the first time, starts a server on `http://localhost:4317` and opens a recorded pricing decision. Nothing is sent to a model.

The five examples are fictional companies with answers written in advance. They ran through the same workflow code as a live session, so the scoring, warnings and replay are real. The opinions are not model output.

Prefer the terminal? These read the same recordings:

```sh
pnpm cli history --examples
pnpm cli show example-pricing
```

When you read a verdict, look at these parts first:

- the headline and the strongest counterargument
- the confidence, and what limits it
- the advisors who disagreed
- the evidence table, which says how each source was checked

## 2. Run your own decision in Claude Code

Use this path if you have Claude Code. It needs no API key, and the work counts toward your Claude plan or whichever account Claude Code uses.

1. Start `claude` in the repository folder.
2. Approve the `hustings` MCP server when asked. You can also approve it later with `/mcp`.
3. Type a decision:

   ```text
   /hustings quick Should we raise our price from $29 to $49 per month?
   ```

A quick session uses 5 to 8 agent runs. Start there. A standard session uses 15 to 27, and a deep one 19 to 47.

Quick sessions do no research and do not stop for confirmation. Standard and deep sessions pause twice: once to confirm how your decision was understood, and once to confirm the council.

To watch it live, run `pnpm start` in another terminal. To use `/hustings` in other projects, see [Claude Code](claude-code.md#use-it-in-other-projects).

## 3. Or use an API provider

Use this path if you want to choose models yourself, or run without Claude Code.

1. Copy `.env.example` to `.env` and set one key, for example `ANTHROPIC_API_KEY`.
2. Run `pnpm start`, open Settings, and choose a default provider and model.
3. Create a session in the app, or run:

   ```sh
   pnpm cli run 'Should we raise our price from $29 to $49 per month?' --depth quick
   ```

   Use single quotes when the text contains `$`, so the shell leaves it alone.

API requests cost money, billed by your provider. No provider has been tested against its live service yet. See [providers](providers.md).

## What to do next

- Record what you decided and when to check it: [outcomes](outcomes.md).
- Learn what the numbers mean: [scoring](scoring.md).
- Read [limitations](limitations.md) before you rely on a verdict.
