# Evaluation

Two different questions need two different tests. Hustings keeps the results apart.

| | Engine checks | Live runs |
| --- | --- | --- |
| Question | Does the process behave correctly when an agent gives a certain answer? | Does a model reach sensible verdicts, and does the council help? |
| Answers come from | Prepared text | A real model |
| Repeatable | Yes | No |
| Cost | None | Your provider bills you |
| Results so far | 32 of 32 scenarios pass | **None** |

**No live results exist.** Nobody has measured whether a council gives better answers than one good prompt, with Hustings. The project makes no such claim. One quick and one standard session have been run live in Claude Code, but that showed only that the steps connect. Neither was graded.

## Engine checks

```sh
pnpm evals
```

This runs 32 scenarios through the real state machine and rewrites [`evals/REPORT.md`](../evals/REPORT.md). They cover arithmetic, conflicting evidence, missing data, anchoring, groupthink, invented citations, hard constraints, pivotal votes, cost overruns and premature agreement. Each also runs under five strategies to check rules that must always hold.

A pass means a safeguard worked against one prepared answer. It says nothing about how often a real model gives such an answer.

## Strategies

All five use the same engine with stages switched on or off, so differences come from the process.

| Id | What it does | Mean requests |
| --- | --- | --- |
| `single` | One answer | 1.0 |
| `vote` | Five independent answers and a verdict | 6.0 |
| `peer-review` | Adds blind review | 11.0 |
| `debate` | Votes, then debate on disagreements | 8.1 |
| `council` | Every stage | 15.2 |

The counts come from the engine scenarios, where the decision is already structured. They leave out the first request, which structures your question.

## Live runs

You need a [provider](providers.md) with a default model chosen in Settings. Start small:

```sh
pnpm evals --live --strategies single,council --limit 3
```

| Option | Meaning |
| --- | --- |
| `--strategies a,b` | Which strategies to run. All five by default |
| `--limit N` | Only the first N scenarios |
| `--only PREFIX` | Scenarios whose id starts with this, such as `anchoring` |
| `--repeat N` | Run each combination N times |

Running everything once takes about 1,300 requests. Live runs use a temporary database, so they do not appear in your history. Results go to `evals/results/`, and the next `pnpm evals` adds them to the report.

### How live answers are graded

By fixed rules. Each scenario lists acceptable kinds of verdict, acceptable options, points that must or must not be mentioned, and sometimes a maximum confidence. Confidence is graded on what the model claimed, before Hustings limits it.

Know the weaknesses:

- The rules look for words. A good answer in unusual words can fail, and a poor one that mentions the right terms can pass.
- The scenarios were written by this project and are short and tidy.
- One run per scenario is noisy. Repeat before you compare, and treat a gap of a few runs as noise.
- A fair comparison should also count cost. A full council uses about 15 times as many requests as a single answer.

If you publish results, include the model, date, number of repeats and the raw file.

## Add a scenario

Add an entry to [`evals/scenarios.ts`](../evals/scenarios.ts) with prepared votes, the engine behaviour you expect, and what a reasonable live verdict looks like. Then run `pnpm evals` and `pnpm test`, and commit the new report.
