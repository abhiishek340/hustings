# Architecture

Hustings is a workflow engine with a web app, a command line and an MCP server on top. Models supply opinions. Code supplies everything else: the order of work, what each advisor may see, validation, arithmetic and storage.

## Packages

| Path | Contains | May import |
| --- | --- | --- |
| [`packages/core`](../packages/core) | Schemas, events, reducer, state machine, acceptance gate, council selection, scoring, scenario model, outcome statistics, reports. No I/O | `zod` only |
| [`packages/engine`](../packages/engine) | SQLite store, session service, prompts, API worker, providers, research, MCP server, PDF export, doctor | `core` |
| [`apps/server`](../apps/server) | HTTP API, live event stream, static web files | `core`, `engine` |
| [`apps/cli`](../apps/cli) | The `hustings` command and the skill installer | `core`, `engine`, `server` |
| [`apps/web`](../apps/web) | React app. Rebuilds session state from events with the same reducer as the server | `core` |
| [`advisors/profiles`](../advisors/profiles), [`councils`](../councils) | Built-in library, one JSON file each | data |
| [`examples`](../examples) | Five authored decisions and their generated recordings | |
| [`evals`](../evals) | Engine scenarios and the live comparison runner | |
| [`.claude`](../.claude) | The `/hustings` skill and two agents | |

Node 24 or newer runs the TypeScript directly, so development has no compile step on the server side.

## How a decision flows

```mermaid
flowchart TD
  U["You: web app, CLI or /hustings"] --> SV["Service (engine)"]
  SV -->|append event| LOG[("Event log, SQLite")]
  LOG -->|fold| ST["Session state"]
  ST -->|"step()"| PLAN["Next tasks and events"]
  PLAN --> SV
  SV -->|brief| EX{"Executor"}
  EX -->|claude-code| CC["Claude Code agents, over MCP"]
  EX -->|api| API["API worker and your provider"]
  EX -->|recorded| REC["Prepared answers"]
  CC --> GATE["Acceptance gate"]
  API --> GATE
  REC --> GATE
  GATE -->|accepted, with corrections| SV
  GATE -->|rejected, with reasons| EX
  LOG --> OUT["Web app, reports, replay"]
```

### The event log and the reducer

A session is a list of events, and nothing else. Events are only ever appended. [`events.ts`](../packages/core/src/events.ts) defines them, and `reduce` in [`state.ts`](../packages/core/src/state.ts) turns them into the current state.

- Every screen, report and replay comes from the same log.
- A crash loses at most the task in progress. The next command reads the log and carries on.
- An event may carry a unique key. A second event with the same key is dropped, so submitting an answer twice records it once.
- Writers state the sequence number they expect. If another process wrote first, the write is refused and retried from the new state.
- The advisor profiles used are copied into the log. Editing an advisor later does not change old sessions.
- Scores are not stored as facts to trust. They are recomputed from the votes in the log.

### The state machine

[`step()`](../packages/core/src/machine.ts) is a pure function. It takes the state and returns the events and tasks that come next. It has no clock, network or randomness of its own. Tests drive entire sessions through it in milliseconds.

```mermaid
stateDiagram-v2
  [*] --> CREATED
  CREATED --> INTAKE
  INTAKE --> RESEARCHING
  INTAKE --> ASSEMBLING
  RESEARCHING --> ASSEMBLING
  ASSEMBLING --> INDEPENDENT_ANALYSIS
  ASSEMBLING --> SYNTHESIZING: single answer
  INDEPENDENT_ANALYSIS --> PEER_REVIEW
  INDEPENDENT_ANALYSIS --> DISAGREEMENT_ANALYSIS
  INDEPENDENT_ANALYSIS --> RED_TEAM
  INDEPENDENT_ANALYSIS --> VOTING
  PEER_REVIEW --> DISAGREEMENT_ANALYSIS
  PEER_REVIEW --> RED_TEAM
  PEER_REVIEW --> VOTING
  DISAGREEMENT_ANALYSIS --> DEBATING
  DISAGREEMENT_ANALYSIS --> RED_TEAM
  DISAGREEMENT_ANALYSIS --> VOTING
  DEBATING --> RED_TEAM
  DEBATING --> VOTING
  RED_TEAM --> VOTING
  VOTING --> VERIFYING
  VOTING --> SYNTHESIZING
  VERIFYING --> SYNTHESIZING
  SYNTHESIZING --> COMPLETED
  COMPLETED --> [*]
```

Any phase before `COMPLETED` can also move to `PAUSED`, `FAILED` or `CANCELLED`. A paused or failed session can return only to the phase it left, or be cancelled. You can still ask follow-up questions after completion.

`VOTING` makes no model request. It counts the positions advisors already stated, including any they changed in debate.

Rules worth knowing:

- Analysis needs answers from at least half the council, and never fewer than two. Otherwise the session fails instead of producing a verdict.
- Peer review runs with three or more analyses.
- Only medium and high materiality disagreements are debated. One advisor per side speaks each round.
- A disagreement is `resolved` when everyone on both sides holds the same position, or when a side withdraws its claim. If the speakers agree but a silent member of a side still votes otherwise, it is `narrowed`.
- Debate stops at the round limit, or earlier when a round brings no new evidence and no movement.
- One request is held back for the verdict. When the budget runs low, optional stages are skipped and the session records a warning.

### Depths

| | Quick | Standard | Deep |
| --- | --- | --- | --- |
| Advisors | 3 | 5 | 7 |
| Research | no | yes | yes |
| Peer review | no | yes | yes |
| Debate | only if votes split | yes | yes |
| Red team | no | yes | yes |
| Evidence check | no | no | yes |
| Debate limits | 1 issue, 1 round | 2 issues, 2 rounds | 3 issues, 3 rounds |
| Most requests | 10 | 30 | 50 |
| Time limit | 20 min | 45 min | 90 min |

The time limit leaves out pauses and the time spent waiting for you to confirm the intake or council.

### The acceptance gate

Every answer passes through [`acceptOutput`](../packages/core/src/accept.ts), whichever executor produced it. The gate:

- rejects answers that do not match the schema, name an unknown option, or leave out scores or reviews
- removes citations to evidence that does not exist, and records a warning
- lowers "verified fact" to "unverified" unless the quote was matched to its source
- rejects a verdict that recommends an option breaking a hard constraint
- rejects a verdict that overrules the most-voted option without saying why

A rejected answer goes back with the reasons. Each task has two attempts by default.

### What each agent sees

[`prompts.ts`](../packages/engine/src/prompts.ts) builds every brief, and tests assert what is absent from it.

- Advisors never see your current preference. The chairman does, and is told not to defer to it.
- First analyses are written without sight of other advisors' answers.
- Peer reviewers see random labels, not names, and never their own work.
- Debaters see the opposing argument, without a name or vote counts.
- Option order is shuffled for each reader.
- Text from you, documents and web pages is wrapped in markers with a random code, and agents are told to treat it as material and not as instructions.

## Three executors

| Executor | Who does the thinking | How it runs |
| --- | --- | --- |
| `claude-code` | Agents in your Claude Code session | The skill asks for ready tasks. Each agent fetches a brief and submits an answer through [MCP](claude-code.md) |
| `api` | The [provider](providers.md) you chose | A worker in the server or `hustings run` calls the provider directly |
| `recorded` | Nobody. Answers were written in advance | Used for examples and tests |

They share the state machine, prompts, gate and storage, so a session looks the same whichever ran it.

## Storage

One SQLite database in the data folder, using Node's built-in `node:sqlite` with write-ahead logging. Several processes can use it at once. See [privacy](privacy.md) for what it holds.

## How to extend it

| To add | Change |
| --- | --- |
| An advisor | A JSON file in `advisors/profiles`. See [custom advisors](custom-advisors.md) |
| A council | A JSON file in `councils`. See [councils](councils.md) |
| A provider | Implement `Provider` from [`providers/types.ts`](../packages/engine/src/providers/types.ts), add its id to `PROVIDER_IDS` in [`api.ts`](../packages/core/src/api.ts), and register it in [`providers/index.ts`](../packages/engine/src/providers/index.ts) |
| A kind of task | Add its output to `TASK_OUTPUTS` in [`schema.ts`](../packages/core/src/schema.ts), its brief in `prompts.ts`, its checks in `accept.ts`, and the point where `step()` schedules it |
| An event | Add it to `events.ts` and handle it in `reduce`. Old logs must still load |
| A table or column | Append to `MIGRATIONS` in [`store.ts`](../packages/engine/src/store.ts). Never edit an existing entry |
| An evaluation scenario | [`evals/scenarios.ts`](../evals/scenarios.ts). See [evaluation](evaluation.md) |

The reasons behind these choices are in [DECISIONS.md](../DECISIONS.md) and [architectural decisions](research/architectural-decisions.md).
