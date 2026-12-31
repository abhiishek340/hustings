# Claude Code

In this mode Claude Code does the thinking and Hustings keeps the record. You stay in your own Claude Code session. A local program decides what happens next, checks every answer and does the arithmetic.

## The parts

| Part | File | Role |
| --- | --- | --- |
| Skill | [`.claude/skills/hustings/SKILL.md`](../.claude/skills/hustings/SKILL.md) | Turns `/hustings` into program calls. Acts as clerk: moves work, asks you questions, reports the result |
| Advisor agent | [`.claude/agents/hustings-advisor.md`](../.claude/agents/hustings-advisor.md) | Completes one task. Has the two MCP tools and nothing else |
| Researcher agent | [`.claude/agents/hustings-researcher.md`](../.claude/agents/hustings-researcher.md) | The same, plus WebSearch and WebFetch |
| MCP server | `pnpm cli mcp`, registered in [`.mcp.json`](../.mcp.json) | Offers two tools over standard input and output |

The MCP tools are:

- `brief`: returns the instructions and output schema for one task, and marks it as started. Long briefs come in parts, because Claude Code saves large tool results to a file the advisor cannot open.
- `submit`: takes the finished answer. It is accepted, or rejected with a list of problems to fix.

An advisor cannot read your files, run commands or browse, because it is not given those tools. Each advisor runs in its own context and sees only its brief.

## Use it in this repository

1. Run `pnpm install`, then start `claude` in the repository folder.
2. Approve the `hustings` MCP server.
3. Type `/hustings` followed by a decision.

| Command | Result |
| --- | --- |
| `/hustings <decision>` | Standard session |
| `/hustings quick <decision>` | Three advisors, no research, no confirmation steps |
| `/hustings deep <decision>` | Seven advisors, research, up to three debate rounds, evidence check |
| `/hustings resume <id>` | Continue a paused or interrupted session |
| `/hustings ask "<advisor>" <question>` | Follow-up to one advisor |
| `/hustings challenge <focus>` | Ask the dissenting advisor to attack the verdict |
| `/hustings compare <id> <id>` | Two verdicts side by side |
| `/hustings simulate <what if>` | Run the subscription model on numbers you supply |
| `/hustings history`, `review`, `export`, `advisors`, `settings`, `doctor` | The matching [CLI](cli.md) command |
| `/hustings create-advisor <expertise>` | Guided profile creation. See [custom advisors](custom-advisors.md) |
| `/hustings create-council <purpose>` | Guided council creation. See [councils](councils.md) |

What happens in a session:

1. The skill creates a session and passes your words through standard input, unchanged.
2. The program lists the tasks that are ready.
3. Claude Code starts one subagent per task, up to three at a time by default.
4. When they finish, the skill asks the program what is next. This repeats until there is a verdict.

## Use it in other projects

Install it for every project:

```sh
pnpm cli install-skill
```

Or for one project:

```sh
pnpm cli install-skill --project /path/to/project
```

The command prints what it will write and asks first.

| Option | Effect |
| --- | --- |
| `--project DIR` | Write to `DIR/.claude` and `DIR/.mcp.json`. Without it, files go to `~/.claude` and the server is registered with `claude mcp add --scope user` |
| `--allow` | Also allow the two MCP tools in `settings.json` |
| `--yes` | Do not ask. Needed when there is no terminal |
| `--force` | Replace files that exist and differ. Without it, nothing is changed |

Installed files contain the absolute path of this checkout and of your Node.js. If either moves, run the command again with `--force`. Then start a new Claude Code session.

## Permissions

Claude Code asks before it uses a tool you have not allowed.

- This repository's [`.claude/settings.json`](../.claude/settings.json) allows `mcp__hustings__brief` and `mcp__hustings__submit`.
- The skill asks for its own script, its two agents and the two tools while it runs.
- WebSearch and WebFetch are not pre-approved. Expect a prompt when the researcher starts.

Allowing the two tools lets an agent write answers into your Hustings database. It gives no access to files or the shell.

## Usage limits

Every advisor turn is a Claude Code subagent run, so it counts toward the limits or billing of the account Claude Code is signed in to.

| Depth | Seats | Agent runs | Hard limit |
| --- | --- | --- | --- |
| Quick | 3 | 5 to 8 | 10 |
| Standard | 5 | 15 to 27 | 30 |
| Deep | 7 | 19 to 47 | 50 |

An agent run usually takes several model turns, and research takes more. A rejected answer uses another attempt. The limit counts answers received, not tokens.

Claude Code does not tell an MCP tool how many tokens a subagent used. Token and cost figures for these sessions therefore show as unknown. They are not estimated.

If you reach a plan limit in the middle of a session, nothing is lost. Continue later with `/hustings resume <id>`.

### What has been tested live

One quick and one standard session have been run from start to finish in Claude Code, on one machine. The standard one included research and both confirmations. [Implementation status](../IMPLEMENTATION_STATUS.md#live-runs-in-claude-code) has the numbers. Deep sessions, follow-ups and challenges have not been run live. They are covered by tests that use prepared answers.

## Why Hustings does not run `claude -p`

Hustings could have launched `claude` in the background for each advisor. It does not, for three reasons.

- **Policy.** Anthropic does not permit third-party developers to route requests through Free, Pro, Max or Ultra plan credentials on behalf of their users. See [Claude Code legal and compliance](https://code.claude.com/docs/en/legal-and-compliance). Here, you run Claude Code yourself, and it calls a local tool.
- **Credentials.** Hustings never reads, stores or asks for your Claude login.
- **Control.** You see the agents run, approve their tools and can stop them.

The only time Hustings runs the `claude` command is in `install-skill` without `--project`, to register the MCP server.

API mode is separate. It uses keys you supply. See [providers](providers.md).

## A different data folder

The skill's script and the MCP server must use the same data. Set `HUSTINGS_HOME` in the shell before you start `claude`.

## Remove it

Delete the `skills/hustings` folder and the two `agents/hustings-*.md` files from the `.claude` folder you installed to.

- User install: run `claude mcp remove --scope user hustings`.
- Project install: remove the `hustings` entry from that project's `.mcp.json`.

If you used `--allow`, remove the two `mcp__hustings__` entries from `settings.json`.
