<p align="center">
  <img src="docs/assets/banner.svg" alt="Hustings. Bring one decision. Hear every side. Leave with a plan." width="100%">
</p>

<p align="center">
  <a href="LICENSE"><img alt="Licence: MIT" src="https://img.shields.io/badge/licence-MIT-8a4b20"></a>
  <img alt="Node 24 or newer" src="https://img.shields.io/badge/node-%E2%89%A5%2024-3d5a4c">
  <img alt="Runs locally" src="https://img.shields.io/badge/runs-locally-1f2a44">
  <img alt="No telemetry" src="https://img.shields.io/badge/telemetry-none-1f2a44">
</p>

Ask an AI whether to raise your prices and it will usually agree with however you phrased the question. Hustings asks several advisors who cannot see each other's answers or your preference. They review each other blind, argue only where they disagree, attack the favourite, and leave you a verdict with a plan, a dissent and a date to check whether it was right.

It runs on your computer. Use it inside **Claude Code** with no API key, in a **web app** with your own model provider, or explore five **recorded examples** with neither.

![The boardroom while a council debates whether to build or buy](docs/assets/screenshots/boardroom.png)

## Try it in two minutes

You need [Node.js 24+](https://nodejs.org) and [pnpm](https://pnpm.io/installation).

```bash
git clone https://github.com/abhiishek340/hustings.git
cd hustings
pnpm install
pnpm demo        # opens a recorded example, no keys needed
```

![A recorded session played from the first question to the verdict](docs/assets/replay.gif)

`pnpm start` opens the full app. `pnpm run doctor` checks your setup (plain `pnpm doctor` is pnpm's own command).

### In Claude Code

Open the cloned folder in Claude Code, approve the `hustings` MCP server when asked, and type:

```text
/hustings Should we raise our price from $29 to $49?
```

To use it in another project, run `pnpm cli install-skill --project ../my-app`. It adds its own files, merges its entry into `.mcp.json`, and does not overwrite anything you have changed. Sessions use your normal Claude Code login and count toward your plan's limits. Hustings never reads your Claude credentials.

## What you get

This is from the recorded pricing example. The company and its figures are fictional.

> **Charge new customers $49 this month. Leave existing accounts alone until you have tested the change on 40 of them.**
>
> Confidence: medium, limited by a narrow lead and one open disagreement. Council: split 3 to 1 to 1.
>
> **Strongest counterargument:** The modelled gap between moving everyone and moving only new customers is about $54,000 over a year. A second engineer depends on that money, and grandfathered prices tend to stay forever.
>
> **Reverse it if** fewer than 21 of the first 400 trials at $49 convert. **Review on** 7 February 2027.

The full report adds the evidence, every advisor's view, the debate, risks, a 7/30/60/90-day plan and success metrics. Export it as Markdown, PDF, HTML or JSON, with names and figures redacted if you like.

| | |
| --- | --- |
| ![A verdict with confidence limits and a plan](docs/assets/screenshots/verdict.png) | ![Evidence with source checks](docs/assets/screenshots/evidence.png) |
| ![Scores by criterion and advisor](docs/assets/screenshots/votes.png) | ![Comparing scenarios](docs/assets/screenshots/scenarios.png) |

## Why trust it more than a chat

- **First answers are frozen.** Each advisor commits before seeing anyone else. If they later change their mind they must say why, and the report shows both votes.
- **Arithmetic is done by code.** Scores, spreads, tie-breaks and "what would change the ranking" come from tested functions, not from a model.
- **Confidence has a ceiling.** Thin evidence, a narrow lead or an open disagreement caps it, whatever the chairman writes.
- **Quotes are checked.** When an agent cites a page, Hustings fetches the page itself and looks for the passage. A citation to evidence that does not exist is removed and noted.
- **"No clear winner" is a real answer.** So is "run this experiment first".
- **It asks how things turned out.** Record what you did, and later what happened. Lessons carry into future sessions if you allow it.

These are safeguards, not proof of good advice. Nobody has measured whether Hustings leads to better decisions, and advisors built on the same model share its blind spots. See the [evaluation report](evals/REPORT.md) for what is and is not tested.

## How a session runs

```mermaid
flowchart LR
  A[Your decision] --> B[Clarify]
  B --> C[Evidence]
  C --> D[Independent views]
  D --> E[Blind review]
  E --> F[Debate the disagreements]
  F --> G[Attack the favourite]
  G --> H[Final votes]
  H --> I[Verdict and plan]
  I --> J[Outcome review]
```

Three kinds of worker can do the thinking. The same engine checks their answers and keeps the record.

```mermaid
flowchart TB
  CC[Claude Code subagents] --> G
  API[Your API provider] --> G
  REC[Recorded examples] --> G
  G[Check every answer] --> L[(Event log in SQLite)]
  L --> S[State, scores, confidence]
  S --> W[Web app]
  S --> R[Reports]
  S --> CLI[CLI and MCP]
```

## Advisors and councils

There are 62 advisors. 32 are roles, such as the Skeptical CFO, the Pricing Strategist and the Reliability Engineer. 30 are lenses drawn from the published work of named people, such as Drucker, Munger and Norman; each lists its sources. **Lenses are simulations. No named person took part in or endorsed this project.**

20 councils cover pricing, product strategy, hiring, acquisitions, architecture, crisis management, career choices and more. Hustings suggests one and you can change any seat. You can also write your own advisor in the app, or with `/hustings create-advisor`.

![The advisor library](docs/assets/screenshots/advisors.png)

## What it costs to run

Hustings is free. The models are not. A session makes this many model runs:

| Depth | Runs | Good for |
| --- | --- | --- |
| Quick | 5 to 8 | A gut check |
| Standard | 15 to 27 | Most decisions |
| Deep | 19 to 47 | Costly or hard to reverse |

We ran one of each of the first two in Claude Code. Quick took 7 runs, 2 minutes and an estimated $1.46 at API prices. Standard took 28 runs, 9 minutes and $5.74. Retries of rejected answers add to the ranges. Yours will differ. You can set a request or time limit, and with an API provider a cost limit, before starting.

## Commands

| Command | What it does |
| --- | --- |
| `pnpm start` | Build if needed, then open the app |
| `pnpm demo` | Open a recorded example |
| `pnpm run doctor` | Check Node, storage, providers and Claude Code |
| `pnpm cli run "question"` | Run a session with your API provider |
| `pnpm cli export latest --format pdf` | Export the latest report |
| `pnpm dev` | Develop with live reload |
| `pnpm check` | Types, lint, tests and build |
| `pnpm test:e2e` | Browser and accessibility tests |

In Claude Code: `/hustings quick`, `deep`, `resume`, `ask`, `challenge`, `compare`, `simulate`, `review`, `export` and `create-advisor`. Run `pnpm cli --help` for the rest.

## Privacy

Sessions are stored in a local SQLite file. The app listens only on your own machine and has no accounts or telemetry. When you run a session, the decision and its evidence go to the model you chose, and research requests go to the sites being read. If that provider fails, Hustings stops and tells you; it never switches to another one. API keys stay on the server side and are not shown in the browser.

## How it compares

We read the source of [11 related open-source projects](docs/research/feature-comparison.md) before building. Several do parts of this well, and [ATTRIBUTIONS.md](ATTRIBUTIONS.md) says what each one taught us.

| | A single chat | Typical open-source council | Hustings |
| --- | --- | --- | --- |
| Independent first answers | No | Usually | Yes, and kept unchanged |
| Blind review | No | Some | Yes, with a different order for each reviewer |
| Scoring | By the model | Often a vote or mean rank | In code, with sensitivity checks |
| Evidence checks | No | Rare | Quotes matched against the source |
| Confidence | Whatever it says | Whatever it says | Capped by fixed rules |
| Outcome tracking | No | Rare | Yes |

## Known limits

- API providers (Anthropic, OpenAI, Gemini, OpenRouter, Ollama and OpenAI-compatible servers) are tested against simulated responses, not live accounts.
- In Claude Code, one quick and one standard session have been run live. A deep one has not.
- PDF export needs Chrome, Edge or Chromium installed.
- It is decision support, not legal, medical, financial or other professional advice.

## Contributing

New advisors, councils and evaluation scenarios are the easiest way in. Start with [CONTRIBUTING.md](CONTRIBUTING.md), and see [ROADMAP.md](ROADMAP.md) for what is next. Please report security problems as described in [SECURITY.md](SECURITY.md).

## Licence and credits

[MIT](LICENSE). Created and maintained by Abhishek Yadav ([@abhiishek340](https://github.com/abhiishek340)).

The name comes from the Old Norse *hús-þing*, an assembly a leader held with their own advisors.
