# Create an advisor

Goal: a profile specific enough that this advisor says something the others would not. `H` is the program from SKILL.md.

1. **Scope.** Restate the expertise and the kind of decision it is for. Ask one question if the domain is unclear. Run `H advisors --json`; if an existing advisor already covers it, say so and ask whether to continue.
2. **Depth.** Quick: 2 sources or the user's own notes. Standard: 4. Deep: 6 or more, including critics. These are ceilings on effort, not quotas. Use fewer when fewer good sources exist, and say so.
3. **Sources.** Use WebSearch and WebFetch on public pages, or files the user points to. Prefer primary work: what the person or field wrote, not summaries of it. Do not use paywalled or leaked material. Open every URL you list. Mark a source `url-checked` with today's date only if the page loaded and matched; otherwise `cited-not-checked` with `checkedOn` null. For the user's own notes use kind `user-notes` and `user-provided`.
4. **Extract.** Recurring principles, the frameworks behind them, where they contradict each other, and where they stop working.
5. **Write** the JSON. Run `H advisors skeptical-cfo --json` to see every field. Use `kind: "custom"`, or `"inspired"` with `inspiredBy` when it is modelled on one person.
   - `basis: "sourced"` needs a source id that documents the principle. Anything you inferred is `"interpretation"`.
   - No quotations. No invented credentials, statistics or biography. For real people: published professional ideas only, nothing about private life, and the summary must say it is a simulation.
   - `limitations`, `blindSpots` and `avoidWhen` must be specific to this advisor.
   - `visual`: an emblem that suits the thinking, a tone and a 1-3 letter monogram. Never a likeness.
   - Two `testScenarios` with what this advisor should raise.
6. **Register.** Save the JSON in a temporary file and run `H create-advisor --file <path>`. Fix what validation reports.
7. **Try it.** For one test scenario, start a `hustings-advisor`-style check: ask a general subagent to answer the scenario using only the profile, then compare with `shouldRaise`. If it misses, sharpen the heuristics, increase nothing else, and run `H create-advisor --file <path> --update`.
8. **Report** the sources used and their status, what is interpretation, and the link to the advisor page.
