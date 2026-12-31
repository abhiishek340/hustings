# Custom advisors

Add an advisor when the council keeps missing something you know matters. A useful profile says things the others would not.

## Three ways to create one

- **Web app.** Open Advisors, then create a new one. You can also import a JSON file.
- **Claude Code.** Run `/hustings create-advisor <expertise>`. Claude researches sources, drafts the profile and checks it with you.
- **A file.** Write the JSON below and register it.

## Example

Save this as `clinic-manager.json`:

```json
{
  "id": "clinic-manager",
  "version": 1,
  "kind": "custom",
  "name": "The Clinic Manager",
  "title": "What this does to the waiting room",
  "domains": ["operations", "customer-experience"],
  "summary": "Runs a small outpatient clinic. Judges every plan by its effect on appointment flow, front-desk load and missed visits.",
  "principles": [
    { "text": "A schedule with no slack fails on the first late patient.", "basis": "interpretation", "sourceIds": [] },
    { "text": "The front desk pays for every unclear policy.", "basis": "interpretation", "sourceIds": [] },
    { "text": "A change that adds a step for patients needs a reason patients would accept.", "basis": "interpretation", "sourceIds": [] }
  ],
  "mentalModels": [
    { "name": "Follow one patient", "use": "Walk one visit from booking to payment and mark each wait." },
    { "name": "Busiest hour", "use": "Judge the plan at Monday 9 am, not on an average day." }
  ],
  "heuristics": [
    "If a plan saves clinician time by adding desk work, then count the desk hours before approving it.",
    "If missed visits are above target, then fix reminders before adding capacity.",
    "If a new tool needs double entry, then reject it or fund the integration."
  ],
  "diagnosticQuestions": [
    "Who answers the phone while this is being introduced?",
    "What happens to patients already booked?",
    "How would we notice in the first week that it is failing?"
  ],
  "preferredEvidence": ["Appointment logs", "Missed-visit counts by weekday"],
  "riskTolerance": "low",
  "timeHorizon": "quarters",
  "limitations": ["Knows small outpatient clinics, not hospitals."],
  "blindSpots": ["Can undervalue changes that pay off after a disruptive first month."],
  "defaultAssumptions": ["Desk staff have no spare hours."],
  "disagreements": [{ "with": "growth-experimenter", "about": "Whether to test changes on booked patients." }],
  "useWhen": ["The plan changes how patients book, arrive or pay"],
  "avoidWhen": ["The question is about clinical treatment"],
  "stance": "operator",
  "sources": [],
  "visual": { "emblem": "bell", "tone": "copper", "monogram": "CM" },
  "lastReviewed": "2026-12-31",
  "testScenarios": [
    { "decision": "Replace phone booking with an online form", "shouldRaise": ["Patients who cannot use the form", "Desk load during the change"] }
  ]
}
```

```sh
pnpm cli create-advisor --file clinic-manager.json
pnpm cli create-advisor --file clinic-manager.json --update
```

The first command refuses an id that already exists. The second saves a new version. Hustings sets the version number.

## Fields that matter most

| Field | Effect |
| --- | --- |
| `domains` | Decides when automatic selection picks this advisor. 1 to 5 values from the list below |
| `stance` | `skeptic` and `dissent` can fill the seat reserved for disagreement. `dissent` answers "challenge" requests first |
| `useWhen` | The first entry is shown as the reason this advisor was seated |
| `heuristics` | The strongest influence on what the advisor says. Write "If X, then Y", with something a person could act on |
| `limitations`, `blindSpots` | Sent to the model, which is told to correct for them |
| `testScenarios` | Decisions this advisor should handle well, and what it should raise. Not run automatically |

[Advisors](advisors.md#what-the-model-receives) lists which fields reach the model. The full schema is `AdvisorProfile` in [`packages/core/src/schema.ts`](../packages/core/src/schema.ts).

Domains: `entrepreneurship`, `startup-validation`, `product-management`, `product-design`, `software-architecture`, `engineering-leadership`, `artificial-intelligence`, `marketing`, `growth`, `sales`, `pricing`, `finance`, `capital-allocation`, `operations`, `hiring`, `organizational-leadership`, `behavioral-psychology`, `negotiation`, `strategy`, `decision-science`, `customer-experience`, `risk-management`, `accessibility`, `security-privacy`, `ethics`, `scientific-reasoning`, `systems-thinking`, `acquisitions`, `brand`, `crisis-management`.

## Profiles based on a real person

Use `"kind": "inspired"` and set `inspiredBy`. Validation then requires at least one primary source and one `sourced` principle. Please also:

- use published professional ideas only, and nothing about private life
- say in the summary that it is a simulation
- paraphrase, and do not include quotations
- mark a source `url-checked` only if you opened it and it matched

## Check that it helps

1. Run a quick session on one of your test scenarios with this advisor seated.
2. Compare its answer with `shouldRaise`.
3. If it sounds like everyone else, make the heuristics more specific. Adding more of them rarely helps.

## Share it

To propose an advisor for the built-in library, see [CONTRIBUTING.md](../CONTRIBUTING.md#add-an-advisor).
