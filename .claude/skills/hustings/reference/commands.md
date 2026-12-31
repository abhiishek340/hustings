# Other commands

`H` is `"${CLAUDE_SKILL_DIR}/scripts/hustings"` as in SKILL.md. `latest` works in place of a session id. Pass user text through `--stdin` with a quoted heredoc.

| Request | Run | Then |
| --- | --- | --- |
| `ask "<advisor>" <question>` about a finished session | `H ask latest "<advisor>" --stdin` | Run the returned task, `H next`, then `H answer <session> <task>` |
| `ask "<advisor>" <decision>` with no session to refer to | `H advisors "<advisor>" --json` to get the id, then a quick session | At the council step confirm with `--advisors <id>` plus one skeptic from `H advisors --json` |
| `challenge <focus>` | `H challenge latest --stdin` | Same as `ask` |
| `challenge <strategy>` with no session | A quick session with `--council red-team` | Present the objections first |
| `compare <a> <b>` | `H compare <a> <b>` | Say what differs and why |
| `simulate <what if>` | Collect the numbers, then `H simulate --inputs '<json>'` | Never fill in a number the user did not give; ask for it. Use `--price-from` and `--price-to` for a price rise |
| `history` | `H history` | |
| `review` | `H review` | For each decision due, ask what happened, then point to the journal page to record it |
| `export` | `H export <session> --format pdf` (or md, html, json) | Offer `--redact` before sharing |
| `advisors` | `H advisors`, or `H advisors <name>` | |
| `create-council` | Draft the JSON with the user, `H create-council --file <path>` | Look at `H councils general` for the shape |
| `settings` | `H settings` | |
| `doctor` | `H doctor` | Explain any warning in one line |

Simulation inputs (all optional except the first three): `startingCustomers`, `pricePerMonth`, `monthlyChurn` (0-1), `leadsPerMonth`, `conversionRate` (0-1), `leadGrowthPerMonth`, `acquisitionCost`, `grossMargin` (0-1), `payrollPerMonth`, `opexPerMonth`, `infrastructurePerMonth`, `oneTimeCost`, `startingCash`, `months`.
