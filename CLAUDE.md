# Claude Code notes

Read [AGENTS.md](AGENTS.md) first. It has the commands and rules for this repository.

- `.claude/skills/hustings` and `.claude/agents` are part of the product. `install-skill` copies them into users' projects, so treat a change there like a code change and run `pnpm test`.
- `/hustings` in this folder runs the product itself. It writes to the user's own database and uses their plan. Do not start a session to test a change unless they ask.
- `.mcp.json` starts the `hustings` server from this checkout. Reconnect it with `/mcp` after you change `packages/engine/src/mcp.ts`.
- Never read or use Claude credentials, and never start `claude -p` from product code.
