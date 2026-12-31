# Outcomes

A verdict is a prediction about the world. The journal lets you find out whether it held.

## 1. Record what you decided

After a verdict, open the session in the Journal and record:

- what you actually decided, and whether you followed the recommendation
- what you expect to happen
- one metric, with its unit, baseline and target
- your own forecast that the target will be met, from 0 to 100%
- a review date

You can record this once, and it cannot be edited afterwards. That is deliberate: a prediction you can change later tells you nothing. The recommendation at that moment is stored with it.

**The forecast is yours.** No model produces it, and it is not the council's confidence. See [scoring](scoring.md#five-numbers-that-are-not-the-same).

## 2. Review it

On the review date, the decision appears as due in the Journal and in the terminal:

```sh
pnpm cli review
```

A review records the actual value and what happened. It then asks two separate questions: was the *process* good, and was the *outcome* good? A sound decision can end badly, and a careless one can get lucky.

You can also note causes, assumptions that failed, a lesson, and a next review date. Lessons become [notes](decision-memory.md) for later sessions. Each review is added to the record. Earlier ones stay.

Reviews are entered in the web app or through the [API](api.md). The terminal only lists them.

## 3. See patterns

| View | Appears when | Shows |
| --- | --- | --- |
| Process and outcome | after the first review | How many decisions had a good process, a good outcome, both or neither |
| Forecast accuracy | after 10 reviewed forecasts with a target | Brier score, and how often each range of forecasts came true |
| Repeated assumptions | the same failed assumption in 2 or more decisions | The wording and the decisions. The wording must match, apart from capitals and punctuation |
| Advisor history | when you ask for it | How often each advisor backed an option you then followed, and how those turned out. Marked as comparable only from 20 sessions |

The Brier score is the average of `(forecast - result)²`, where the result is 1 if you met the target and 0 if not. Zero is perfect. Always saying 50% scores 0.25.

For ten forecasts of 90, 80, 70, 60, 90, 30, 20, 50, 80 and 70%, where the 1st, 2nd, 4th, 5th, 8th and 10th came true, the squared errors add up to 1.82, so the score is **0.182**.

## Read these numbers with care

Ten decisions are few. A single result can move the score a lot, and you chose which decisions to record. None of these views shows that Hustings improved a decision, because nobody can see what would have happened without it.
