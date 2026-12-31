# Feature comparison

Verified by reading source at the commits listed in [source-provenance.md](source-provenance.md). No upstream code or tests were run.

**Key**

- **Code**: implemented in executable code.
- **Prompt**: instructed in Markdown or a prompt; depends on model compliance.
- **Partial**: present with a material gap, explained in the notes.
- **No**: not found. **n/a**: does not apply to the design.

## Deliberation

| Repository | Independent first round | Anonymised review | Per-reviewer shuffle | Self-ranking prevented | Targeted debate |
|---|---|---|---|---|---|
| nateherkai/roast-room | Code + Prompt (1) | No, named | No | n/a, no peer ranking | Code: cruxes and pressure lines |
| SuperShary/claude-council | Partial (2) | No, named | No | n/a, no peer ranking | Prompt: named clashes, fault lines |
| SebAustin/Boardroom | Code | No, named | No | n/a, own position included in "others" | No, general rebuttal |
| unhingged/council | Prompt, sub-agents | Prompt | **Prompt** | Prompt: own answer omitted | No, general response |
| karpathy/llm-council | Code | Code | No, fixed order | No | No debate |
| hagelien/kounsel | Code | Partial (3) | No, fixed order | No | Code: claim and paragraph modes |
| AlexLisong/ai-council-public | Code | Code | No (4) | Code: own position excluded | Partial: critique all peers |
| alexclowe/aicouncil | Code | Partial (5) | No, fixed order | No | Partial: adversarial mode |
| Aldo10012/llm-council | Code | Code | No, fixed order | No (6) | No debate |
| aiwithremy/claude-skills-llm-council | Prompt, sub-agents | Prompt | No, one shared random mapping | No | No debate |
| vmuttineni-1/board-of-advisors | No, one shared context | No | No | n/a | Prompt: moderator challenges |

1. Code in the API runner; sub-agents in the default skill runner.
2. Sub-agents per council, only in deep mode or full mode with three or more councils. Members within a council share a context.
3. Anonymous in Stage 2; free-form and ranking feedback in later rounds uses model names.
4. The prompt claims random order; the code uses roster order.
5. Anonymous in synthesised mode; named in debate mode.
6. The prompt tells reviewers one answer is their own.

## Scoring, evidence and lifecycle

| Repository | Deterministic scoring | Evidence registry | Persistence | Resume | Outcome tracking | Scenario simulation |
|---|---|---|---|---|---|---|
| nateherkai/roast-room | Partial: weighted scores in code, label and overrides left to the model | Partial: source ids for persona quotes only | Session files | No; viewer rebuilds state from files | No; "revisit" text only | No |
| SuperShary/claude-council | No, model tallies votes | No; persona sources listed | Optional Markdown minutes | No; follow-ups in chat | No; tripwires as text | No |
| SebAustin/Boardroom | Partial: plurality in code, separate from synthesis | No | Exports only; telemetry write appears unreachable | No | No | No |
| unhingged/council | No | No | Session files | No; can re-run one advisor | No | No |
| karpathy/llm-council | Code: mean rank | No | JSON per conversation; rank metadata not saved | No | No | No |
| hagelien/kounsel | Code: mean rank, claim majority | No; search text as context | JSON plus index | No | No | No |
| AlexLisong/ai-council-public | Code: quorum | No | SQLite, saved per round | Partial: rounds kept, run marked interrupted | No | No |
| alexclowe/aicouncil | Code: mean rank | No | Supabase | Partial: user-driven continuation of debates | Partial: API only, stats route shadowed | Partial: four written scenarios, no numeric model |
| Aldo10012/llm-council | Code: mean rank | No | On request | No | No | No |
| aiwithremy/claude-skills-llm-council | No | No | On request | No | No | No |
| vmuttineni-1/board-of-advisors | No | Partial: web check of 2-4 claims | Condensed Markdown | Partial: continue a recent session | No | No |

## Engineering and licence

| Repository | UI | Tests (definitions, not run) | CI in repo | Licence |
|---|---|---|---|---|
| nateherkai/roast-room | Animated local web room, replay, PDF | None; live smoke script | No | MIT, code only |
| SuperShary/claude-council | Chat output | None | No | MIT |
| SebAustin/Boardroom | Gradio | 32 | No | MIT |
| unhingged/council | Chat output | None | No | MIT |
| karpathy/llm-council | React | None | No | **None** |
| hagelien/kounsel | React, MCP | ~439 Python, small JS file | No | MIT |
| AlexLisong/ai-council-public | React | 86 Python, 23 JS | Yes | MIT |
| alexclowe/aicouncil | React | None | No | MIT text; upstream basis unclear |
| Aldo10012/llm-council | Chat output | One stubbed script | No | MIT; some text of unlicensed origin |
| aiwithremy/claude-skills-llm-council | Chat output | None | No | **None** |
| vmuttineni-1/board-of-advisors | Chat output | None | No | MIT text, no holder named |

## Gaps no upstream fills

- Per-reviewer shuffling done in code, with the mapping saved for audit.
- Claims about the user's decision linked to evidence records that the verdict depends on.
- Resuming an interrupted run from its last completed step.
- A numeric scenario or sensitivity model.
- A working loop from verdict to recorded outcome to calibration.

These are findings about the 11 repositories only, not about the wider market.

## Commercial products

Five hosted products were reviewed from their public pages only; what follows is what vendors claim. See [commercial-landscape.md](commercial-landscape.md) for details and dates.

| | AI Boardroom Lab | Counsel | Decideria | ReasonBoard | Ask the AI Council |
|---|---|---|---|---|---|
| Process | Debate, vote, verdict | Four rounds, independent openings | Turn-taking debate | Independent, then synthesis | Advisors challenge, chairman decides |
| Claim-level citations | Not mentioned | Not mentioned | Not mentioned | Not mentioned | Not mentioned |
| How confidence is computed | Not mentioned | Not mentioned | Not mentioned | Not mentioned | Not mentioned |
| Outcomes compared with forecasts | Not mentioned | Not mentioned | Not mentioned | Not mentioned | Not mentioned |
| Runs locally | Not mentioned | Not mentioned | Not mentioned | No | Not mentioned |
