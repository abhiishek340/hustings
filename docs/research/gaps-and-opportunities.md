# Gaps and opportunities

Based on the [commercial pages](commercial-landscape.md), the [literature](literature.md) and a **skim** of eleven open-source repositories on 2026-12-31 (READMEs, skill files and keyword searches; nothing was executed). This is not a code audit, so "did not find" does not mean "does not exist". The [upstream analysis](upstream-analysis.md) read the code in depth and takes precedence where the two differ.

## What already exists

Credit where due. These are not gaps:

| Capability | Example |
|---|---|
| Isolated advisor contexts | [unhingged/council](https://github.com/unhingged/council), [Aldo10012/llm-council](https://github.com/Aldo10012/llm-council) |
| Anonymised peer review | [karpathy/llm-council](https://github.com/karpathy/llm-council) |
| Anonymised **and** shuffled debate rounds | [unhingged/council](https://github.com/unhingged/council) |
| Multi-provider support, web search, claim-level critique, cost reporting | [hagelien/kounsel](https://github.com/hagelien/kounsel) |
| Quote checking, session replay, kill criteria, revisit date | [nateherkai/roast-room](https://github.com/nateherkai/roast-room) |
| Tripwires, recorded dissent, vote board | [SuperShary/claude-council](https://github.com/SuperShary/claude-council) |
| User joins between rounds; agreement labelled as not proof | [AlexLisong/ai-council-public](https://github.com/AlexLisong/ai-council-public) |

Roast Room is the strongest reference for deliberation in Claude Code, and kounsel for provider breadth. We should not claim any of the above as our invention.

## Gaps

| Gap | What we saw | Opportunity | Priority |
|---|---|---|---|
| **Outcome learning** | Roast Room records a revisit condition. alexclowe/aicouncil has a predictions table and outcome API, but [no UI for it](upstream-analysis.md). We found no finished loop | Turn verdicts into dated, checkable predictions; `review` compares them with reality and builds a personal calibration history | High |
| **Explained confidence** | Confidence is usually a number or label from the model | Compute it from visible inputs | High |
| **Honest abstention** | Our search found no explicit "insufficient evidence" verdict | A first-class verdict with the cheapest way to resolve the unknown | High |
| **Claim-to-source checks** | Roast Room checks advisor quotes against its own library. We found no equivalent for facts about the user's decision | Evidence ledger: claim, passage, source, date, check status | High |
| **Value of debate** | No tool we saw shows whether debate changed the answer | Show the independent baseline beside the final result, with cited reasons for each change | High |
| **Order robustness** | Shuffling exists; we found no test of whether the verdict survives reordering | Judge in two orders and report instability | Medium |
| **Scenario comparison** | AI Boardroom Lab lists a What-If tool | Change an assumption, re-score without rerunning every advisor, show what flips the decision | Medium |
| **Portable decision records** | Formats differ by tool | Versioned, documented schema shared by skill, CLI and web app | Medium |
| **Ownership** | The five commercial products are hosted | Local files, no account, no telemetry, and a clear list of what goes to a model provider | High |

## Positioning

> A decision record you can check, not a chat you have to trust.

Personas and a debate animation are table stakes. The defensible parts are the evidence ledger, computed confidence, the no-debate baseline, and following a decision through to its outcome.

## Build order

1. Session schema and append-only event log. Replay, export and evaluation all depend on it.
2. Independent positions, baseline tally and seeded anonymised challenge.
3. Evidence ledger and deterministic checks.
4. Computed confidence and abstention.
5. Outcome review and calibration.
6. Scenario re-scoring.

A deterministic demo provider belongs in step 1, so tests and first runs need no API key. Its output must be labelled as demo data.

## Risks

- **False rigour.** Scores on weak evidence look more credible than prose. Show inputs and gaps beside every score.
- **Few outcomes.** One user makes few major decisions, so calibration stays weak for a long time. Show the sample size and hold back curves until there is enough data.
- **Prompt injection.** Retrieved pages and user files are untrusted data and must not be treated as instructions.
- **Cost.** Debate multiplies calls. Estimate before running and offer a no-debate mode.
- **Real people as personas.** Several tools simulate named individuals. Role-based advisors avoid the misattribution and endorsement problem.

## Licensing

We found no `LICENSE` file in karpathy/llm-council or aiwithremy/claude-skills-llm-council. Treat both as ideas only and copy no code or prompts unless permission is confirmed.

The other nine carry an MIT `LICENSE`, but that is not enough on its own: some include text or code derived from the two unlicensed projects. Follow [source-provenance.md](source-provenance.md) for each repository before reusing anything.
