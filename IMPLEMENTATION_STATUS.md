# Implementation status

What works, how it was checked, and what was not. Updated 2026-12-31 for version 0.1.0.

**Tested**: automated tests cover it and pass. **Run**: used for real at least once. **Simulated**: tested only against prepared responses.

| Area | State | How it was checked |
| --- | --- | --- |
| Session engine: stages, event log, recovery, budgets | Tested | Unit and integration tests, 32 evaluation scenarios |
| Scoring, sensitivity, blind review, confidence limits | Tested | Unit tests with hand-calculated cases |
| Scenario model | Tested | Unit tests |
| Claude Code mode | Run | See [live runs](#live-runs-in-claude-code) |
| API providers: Anthropic, OpenAI, Gemini, OpenRouter, Ollama, OpenAI-compatible | **Simulated** | No live account was used |
| Page fetching, quote matching, network protections | Tested | Prepared pages and blocked addresses |
| Library: 62 advisors, 20 councils, 5 examples | Tested | Schema, references, duplicate text, tone |
| Local server | Tested | Host, origin and content-type checks, exports, live events |
| Web app | Tested | Browser tests, automated accessibility checks in both themes, four screen sizes |
| Reports: Markdown, HTML, JSON, PDF | Tested, Run | PDF pages were also inspected by eye. It needs Chrome, Edge or Chromium |
| Skill installer | Run | Installed into a separate project with existing Claude settings, which were kept |
| Clean install and standalone bundle | Run | macOS, Node 26. CI is configured for Ubuntu and macOS on Node 24 and 26 but has not run yet |

## Test results

From the last full run on 2026-12-31, on macOS with Node 26. All of them passed.

| Command | Result |
| --- | --- |
| `pnpm test` | 609 passed, 2 skipped. The skipped cases (refusals, and falling back when a schema is rejected) do not apply to Ollama |
| `pnpm test:e2e` | 61 passed, in Chromium |
| `pnpm evals` | 32 of 32 scenarios |
| `pnpm typecheck`, `pnpm lint`, `pnpm build` | No errors |
| `pnpm check` in a clean copy of the repository | Passed |

`pnpm start`, `pnpm demo` and `pnpm dev` were each started from the clean copy and answered requests.

## Live runs in Claude Code

All on one Mac on 2026-12-31, each once. Costs are Claude Code's own estimates at API prices.

| Session | Result | Agent runs | Time | Estimated cost |
| --- | --- | --- | --- | --- |
| Quick | Completed | 7 | 2 min 16 s | $1.46 |
| Standard, with research and both confirmations, from a separate project | Completed | 28 | 9 min 25 s | $5.74 |
| Resume at the verdict step | Completed | 1 | 1 min 12 s | $0.65 |

In the standard session the researcher returned eight findings. The program opened the cited pages itself, matched seven quotes and marked the eighth unverified because its page could not be read.

That session also found a fault: the chairman's brief was too long for one tool result, so Claude Code gave the task to a general-purpose agent. Long briefs now arrive in parts. The third run repeated that step and the restricted agent completed it.

## Not verified

- Any provider with a real API key.
- Deep sessions, follow-up questions and challenges in a live Claude Code session.
- Windows. The skill launcher is a POSIX shell script.
- Screen readers, tested by a person. Automated checks find only part of what matters.
- Whether the advice is good. The evaluations test the safeguards, not the quality of decisions.
