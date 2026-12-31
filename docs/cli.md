# Command line

The examples use `hustings`. From a checkout, write `pnpm cli` instead, or [install the command](installation.md#get-a-hustings-command).

- `--json` prints machine-readable output.
- A session can be a full id, the start of one, or `latest`.
- `--stdin` reads long text from standard input.
- Put text that contains `$` in single quotes.
- Errors exit with code 1. A rejected `submit` exits with code 2.

## Start

| Command | What it does |
| --- | --- |
| `hustings serve [--port N] [--no-open]` | Starts the local app |
| `hustings serve --demo` | Starts it on a recorded example |
| `hustings doctor` | Checks the installation |
| `hustings install-skill [--project DIR] [--allow] [--yes] [--force]` | Adds `/hustings` to Claude Code. See [Claude Code](claude-code.md) |
| `hustings help`, `hustings version` | Help and version |

## Decide

| Command | What it does |
| --- | --- |
| `hustings run 'question' [--depth D]` | Full session with your API provider. Does not stop for confirmation |
| `hustings new 'question' [--depth D] [--council ID]` | Creates a session for Claude Code to run |
| `hustings confirm SESSION [--answers JSON] [--advisors a,b,c]` | Confirms the decision, then the council |
| `hustings pause`, `resume` or `cancel SESSION` | Changes a session. Cancelling is final |
| `hustings ask SESSION ADVISOR 'question'` | Schedules a follow-up to a seated advisor |
| `hustings challenge SESSION ['focus']` | Schedules an attack on the verdict by the dissenting advisor |
| `hustings answer SESSION TASK` | Prints a finished follow-up |

Options for `new` and `run`:

| Option | Meaning |
| --- | --- |
| `--depth` | `quick`, `standard` (default) or `deep` |
| `--council` | A council id. Without it, one is chosen from your wording |
| `--seats` | 2 to 9 advisors |
| `--workspace` | A workspace id. The default is the oldest workspace |
| `--no-gates` | Skip both confirmation steps |

`ask` and `challenge` schedule a task. Something must still answer it: Claude Code, or a running server if the session uses an API provider.

### Commands used by the Claude Code skill

You rarely need these by hand. They are the way to connect another agent host.

| Command | What it does |
| --- | --- |
| `hustings next SESSION [--reclaim]` | Prints ready tasks and what the session is waiting for. `--reclaim` recovers tasks whose agent stopped without answering |
| `hustings brief SESSION TASK` | Prints the instructions and schema, and marks the task as started |
| `hustings submit SESSION TASK [--file F]` | Submits an answer as JSON from a file or standard input |
| `hustings mcp` | Runs the MCP server |

`--reclaim` treats every running task as abandoned. Use it only when all agents have returned.

## Look back

| Command | What it does |
| --- | --- |
| `hustings history [--search TEXT] [--examples]` | Lists sessions |
| `hustings show SESSION` | Status and verdict |
| `hustings report SESSION` | The full report as Markdown |
| `hustings compare SESSION SESSION` | Two verdicts side by side |
| `hustings export SESSION [--format F] [--out FILE]` | Writes a report |
| `hustings review` | Lists decisions due for an outcome review |

Export options:

| Option | Meaning |
| --- | --- |
| `--format` | `md` (default), `html`, `pdf` or `json` |
| `--out` | File name, or `-` for standard output |
| `--force` | Replace an existing file |
| `--redact` | Remove key, email and phone patterns |
| `--terms a,b` | Also remove these words. Turns on redaction |
| `--money` | Also remove amounts. Turns on redaction |

Redaction is best effort. Read the file before you share it. See [privacy](privacy.md#redaction).

## Simulate

```console
$ hustings simulate --price-from 29 --price-to 49 --unit-cost 6
Gross profit holds as long as you lose fewer than 46.5% of customers.
Formula: 1 - (old price - unit cost) / (new price - unit cost)
```

For a monthly projection, pass numbers as JSON:

```sh
hustings simulate --inputs '{"startingCustomers":100,"pricePerMonth":50,"monthlyChurn":0.05,"months":6}'
```

The first three fields are required. `--file` reads the JSON from a file. See the [scenario model](scoring.md#scenario-model) for all fields and formulas.

## Library

| Command | What it does |
| --- | --- |
| `hustings advisors [ID] [--domain D]` | Lists advisors, or describes one. Names work too |
| `hustings advisors --enable ID`, `--disable ID` | Turns an advisor on or off |
| `hustings create-advisor --file F [--update]` | Adds an advisor, or saves a new version |
| `hustings councils [ID]` | Lists councils, or prints one as JSON |
| `hustings create-council --file F` | Adds a council |
| `hustings settings` | Shows provider routing. Edit it in the app |

## Debugging

Set `HUSTINGS_DEBUG=1` to print a stack trace for unexpected errors.
