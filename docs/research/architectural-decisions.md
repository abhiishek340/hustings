# Architectural decisions

What the research changed. Upstream evidence is in [upstream-analysis.md](upstream-analysis.md) and papers in [literature.md](literature.md). Later decisions go in [DECISIONS.md](../../DECISIONS.md).

| Finding | Decision |
| --- | --- |
| Hosts, APIs and recordings each had their own workflow in the projects we read | One pure `step(state)` function drives every mode. Executors only answer tasks. |
| roast-room showed that one event stream can serve live view and replay | State is a fold over an append-only log. The UI, CLI, reports and replay use the same reducer. |
| No project could resume an interrupted run | Tasks have deterministic ids and leases. Submitting twice is harmless. Abandoned work is offered again. |
| Some projects turned a failed or unreadable answer into a vote | Every output passes one gate. It is accepted, or returned with problems to fix. A missing advisor holds no vote. |
| Rules such as "never recommend the ruinous option" lived only in prompts | Hard constraints, confidence limits and citation checks are code. |
| Models ranked their own answers, in a fixed order | Each reviewer gets separately shuffled labels and order, without their own work. Order effects are measured. |
| Independent voting explains much of the gain credited to debate (arXiv 2508.17536) | Initial ballots are frozen. Debate runs only on material, named issues, and can be turned off to compare. |
| Debate can turn right answers into wrong ones (arXiv 2509.05396) | A change of position must name its cause. Drift to the majority without one is flagged. |
| Models agree too easily (arXiv 2509.23055, 2310.13548) | The user's preference is withheld from advisors. One seat is responsible for dissent. Unanimity raises a warning. |
| Models overstate confidence (arXiv 2306.13063) | Confidence is capped by a published rule table. "Insufficient evidence" is a valid verdict. |
| Citations are often wrong (arXiv 2305.14627) | The app fetches each source itself and looks for the quoted words. |
| Anthropic does not permit third-party apps to route requests through subscription credentials | The app never calls `claude`. Claude Code calls the app, through a two-tool MCP server. |
| Upstream licence chains were unclear in places | Nothing was copied. |

## Chosen stack

- **Node 24+ running TypeScript directly.** No build step in development. The built-in SQLite has full-text search, so there is no native module to compile.
- **Four code areas, not twelve packages.** `core` is pure and runs in the browser. `engine` does I/O. `server` and `cli` are thin. Splitting scoring, memory or reports into packages would add wiring and no isolation.
- **No provider SDKs.** Six providers need one request shape each. Plain `fetch` keeps the supply chain small and makes errors uniform.
- **Plain CSS with tokens, and CSS animation.** Tailwind and an animation library were considered. Neither earned its weight.
- **PDF through the user's own Chromium browser.** Bundling one would add hundreds of megabytes.
