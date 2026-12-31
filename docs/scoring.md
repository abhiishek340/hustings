# Scoring

Models give opinions as votes and 0 to 10 scores. Every calculation after that is ordinary code in [`packages/core/src/scoring.ts`](../packages/core/src/scoring.ts), and the same votes always give the same result.

The worked numbers on this page came from running that code.

## Five numbers that are not the same

| Concept | Question it answers | It is not |
| --- | --- | --- |
| **Preference score** | How well does each option do on your criteria, in the advisors' view? | A chance of success |
| **Consensus** | How many advisors voted for the same option? | Proof that they are right |
| **Evidence strength** | How well are the facts backed by sources that were checked? | A measure of whether the advice is good |
| **Recommendation confidence** | How firmly does the record support this verdict? Low, medium or high | A percentage or a probability |
| **Forecast** | How likely do *you* think your target is? | Produced by a model |

Only the forecast is a probability, and it comes from you when you [record an outcome](outcomes.md).

## Preference score

The example compares raising a price with holding it. There are three criteria with weights 50, 30 and 20. Risk is a *cost* criterion, so 10 is worst.

| Advisor | Vote | Raise: value, feasibility, risk | Hold: value, feasibility, risk |
| --- | --- | --- | --- |
| Ana | Raise | 8, 7, 4 | 5, 9, 2 |
| Ben | Raise | 9, 6, 5 | 4, 8, 3 |
| Cy | Hold | 6, blank, 7 | 6, 9, 2 |

**Step 1. Normalise the weights.** Each weight is divided by the total: 0.5, 0.3 and 0.2.

**Step 2. Turn cost scores around.** `score = 10 - score`. Ana's risk score of 4 becomes 6.

**Step 3. Take each advisor's weighted mean.** Blank scores are left out. They do not count as zero.

```text
score = sum(weight × value) / sum(weights that have a value)

Ana, Raise: 0.5×8 + 0.3×7 + 0.2×6            = 7.30
Cy,  Raise: (0.5×6 + 0.2×3) / (0.5 + 0.2)    = 5.14
```

**Step 4. Combine advisors.** Every advisor counts equally.

| | Ana | Ben | Cy | Mean | Median | Spread | Coverage | Votes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| Raise | 7.30 | 7.30 | 5.14 | **6.58** | 7.30 | 1.25 | 90% | 2 |
| Hold | 6.80 | 5.80 | 7.30 | **6.63** | 6.80 | 0.76 | 100% | 1 |

- Options are ranked by the mean.
- Spread is the sample standard deviation, which divides by `n - 1`.
- Coverage is the share of the weighted scores that were filled in.
- An option that breaks a hard constraint keeps its scores but is not ranked. The red team step is what reports these breaches, so quick sessions, which skip it, do not exclude options this way.

Here Hold leads by **0.05**, although Raise has more votes. Hustings shows that conflict instead of hiding it.

## Would the ranking survive small changes?

| Check | Method | Example |
| --- | --- | --- |
| Weight stability | Rescale every weight by a random factor from 0.7 to 1.3, 1,000 times. Count how often the leader stays first. The seed is fixed for a session, so the result repeats | 57% |
| Half and double | Halve, then double, one weight at a time | Doubling value puts Raise first |
| Tipping point | Move one weight in steps of 1 percentage point until the leader changes | Raise leads once value reaches 51% |
| Pivotal advisors | Remove one advisor at a time | Without Cy, Raise leads |

Weight stability says how much the ranking depends on your weights. It is not a chance of success.

## Result

| Result | Rule |
| --- | --- |
| `insufficient-evidence` | No option can be ranked, the leader's coverage is under 50%, or fewer than half the advisors voted |
| `clear-leader` | Lead of at least 0.75 and stability of at least 90% |
| `narrow-leader` | Lead of at least 0.25 and stability of at least 65%. Also a clear leader that depends on one advisor, or the only option left |
| `no-clear-winner` | Anything else |

The example, with a lead of 0.05 and stability of 57%, is `no-clear-winner`.

The recorded pricing example leads by 0.59 with 100% stability, so it is a `narrow-leader`.

## Consensus

Consensus is the share of votes cast for the most popular option. Abstentions are not counted.

| Level | Share |
| --- | --- |
| `unanimous` | 100%, with at least two votes |
| `strong` | 70% or more |
| `split` | less than 70% |
| `none` | nobody voted |

In the example 2 of 3 voted for Raise. That is 67%, so the council is `split`. Hustings also shows the average spread between advisors' scores, here 1.00.

## Evidence strength

| Level | Rule |
| --- | --- |
| `strong` | At least 3 matched quotes, from at least 2 sources, and no mismatches |
| `moderate` | At least 1 matched quote, or at least 3 facts supplied by you |
| `weak` | Some evidence, but none of the above |
| `none` | No evidence |

Two matched quotes and one unchecked report make `moderate`. [Research](research.md#how-a-source-is-checked) explains the statuses.

## Recommendation confidence

The chairman suggests a confidence level. Code then limits it to the lowest ceiling that applies:

| Situation | Highest confidence |
| --- | --- |
| Evidence is `none` or `weak` | low |
| Result is `no-clear-winner` or `insufficient-evidence` | low |
| Evidence is `moderate` | medium |
| Result is `narrow-leader` | medium |
| Votes and scores favour different options | medium |
| A high-materiality disagreement is still open | medium |

The chairman may go lower, never higher. In the example, with moderate evidence and one open disagreement, a claim of "high" becomes **low**, and the verdict lists every reason.

A single-answer session has no votes. Its ceiling is medium with strong evidence, and low otherwise.

## Peer review

Each reviewer scores anonymous answers from 1 to 10 on several criteria. Reviewers differ in how generous they are, so Hustings also expresses each score relative to that reviewer's own average:

```text
relative score = (score - reviewer's mean) / reviewer's standard deviation
```

A reviewer who gives three answers 8, 6 and 7 produces 1.22, -1.22 and 0.

Hustings also checks whether answers shown first were ranked higher. It compares the order shown with the ranking given, using Spearman's rank correlation. If answers appeared as A, B, C and were ranked A, C, B, the correlation is 0.5. With three or more reviewers and an average of 0.5 or more in either direction, the session shows a warning.

**Peer standings do not change votes, scores or rankings.** You can read them, and the chairman sees them next to the arguments. Using them as weights would let a reviewer bias decide the result out of sight.

## Scenario model

The scenario tool projects a subscription business month by month. It is a calculator. No model is involved, and it knows only the numbers you enter.

For each month:

```text
leads      = leads per month × (1 + lead growth) ^ (month - 1)
churned    = customers × churn
new        = leads × conversion rate
customers  = customers - churned + new
revenue    = customers × price
costs      = revenue × (1 - gross margin) + payroll + operating expenses
             + infrastructure + new × acquisition cost
net        = revenue - costs
```

The one-time cost is taken from cash and from the running total before month 1. Customers can be fractions, so read them as averages.

Starting customers, price and churn are required. A blank gross margin means 100%. Blank starting cash means cash is not tracked. Any other blank counts as zero, and the result lists those fields.

### Example

100 customers paying $50, 5% churn, 200 leads at 5% conversion, $100 to acquire each customer, 80% gross margin, $3,000 payroll, $2,000 one-time cost and $10,000 in cash, for 6 months:

| Month | Customers | Revenue | Costs | Net | Cash |
| --- | --- | --- | --- | --- | --- |
| 1 | 105 | $5,250 | $5,050 | $200 | $8,200 |
| 2 | 110 | $5,488 | $5,098 | $390 | $8,590 |
| 3 | 114 | $5,713 | $5,143 | $571 | $9,161 |
| 4 | 119 | $5,927 | $5,185 | $742 | $9,902 |
| 5 | 123 | $6,131 | $5,226 | $905 | $10,807 |
| 6 | 126 | $6,325 | $5,265 | $1,060 | $11,867 |

Total net after the one-time cost is $1,867. The first profitable month is month 1, and the one-time cost is paid back in month 5.

### Which input matters most

Each input is moved down and up by 20% while the others stay fixed. The four largest effects on total net:

| Input | 20% lower | 20% higher | Swing |
| --- | --- | --- | --- |
| Price | -$3,706 | $7,440 | $11,147 |
| Starting customers | -$2,160 | $5,894 | $8,053 |
| Payroll | $5,467 | -$1,733 | $7,200 |
| Churn | $2,717 | $1,043 | $1,674 |

The price at which total net is zero is **$46.65**.

This changes one input at a time, so it misses effects that move together. A higher price often raises churn. Enter that yourself as a separate scenario.

### How many customers can a price rise lose?

```text
largest loss = 1 - (old price - unit cost) / (new price - unit cost)
```

Going from $29 to $49 with a unit cost of $6 gives `1 - 23/43`, or **46.5%**. Losing more than that lowers monthly gross profit.

## What these numbers cannot tell you

Scores are opinions from simulated advisors, turned into numbers. The arithmetic is exact and the inputs are not. A clear leader means the advisors' scores agree under your criteria. It does not mean the option will work.
