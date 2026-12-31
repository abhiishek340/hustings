# Councils

A council is a list of seats and the criteria used to score your options. Hustings has 20.

## Choose one

You can name a council when you start:

```sh
pnpm cli new 'Should we raise our price from $29 to $49?' --council pricing
```

If you do not, Hustings scores every council against your question:

- 1 point for each council keyword found in the question, situation or options
- 1 more point if that keyword is in the question itself or the restated decision
- 2 points for each domain the council shares with the decision

The highest score wins. If nothing matches, the general council is used. Standard and deep sessions then show you the proposal, and you can swap seats, change criteria weights or pick your own advisors before any analysis starts.

Seats are filled in order, so the first three matter most in a quick session. In every built-in council, one of the first three goes to a skeptic or dissenter.

## Built-in councils

| Council | Id | For |
| --- | --- | --- |
| [Acquisition Council](../councils/acquisition.json) | `acquisition` | Buying or selling a business, product line or team, including price, structure and integration. |
| [AI Product Council](../councils/ai-product.json) | `ai-product` | Whether and how to use AI in a product or process, including model choice, evaluation, oversight, cost and acceptable error. |
| [Business Validation Council](../councils/business-validation.json) | `business-validation` | Testing whether a business idea deserves more time or money before it is built. |
| [Crisis Management Council](../councils/crisis-management.json) | `crisis-management` | Urgent situations with continuing or imminent harm to people, operations, finances or reputation. |
| [Custom Council](../councils/general.json) | `general` | A broad, balanced starting point for any decision. Change the seats, criteria and weights to suit the question. |
| [Customer Experience Council](../councils/customer-experience.json) | `customer-experience` | Service, support, onboarding, policy and journey changes that customers will feel directly. |
| [Design Review Council](../councils/design-review.json) | `design-review` | Judging interface, product or visual design directions before they are built or shipped. |
| [Engineering Architecture Council](../councils/engineering-architecture.json) | `engineering-architecture` | Technical structure, platform, migration, build-or-buy and rewrite decisions that are expensive to reverse. |
| [Executive Leadership Council](../councils/executive-leadership.json) | `executive-leadership` | Company-wide choices on direction, structure, priorities, culture and major change. |
| [First Principles Council](../councils/first-principles.json) | `first-principles` | Rebuilding a problem from what is known to be true, when convention or habit is driving the options. |
| [Hiring Council](../councils/hiring.json) | `hiring` | Opening, shaping and filling roles, including promote, contract or hire, and choosing between types of candidate. |
| [Investment Analysis Council](../councils/investment-analysis.json) | `investment-analysis` | Committing capital to a company, asset, fund or large internal project. For analysis and education only, and not personalized financial advice. |
| [Marketing Council](../councils/marketing.json) | `marketing` | Positioning, campaigns, channels, content and budget for reaching and persuading an audience. |
| [Personal Career Council](../councils/personal-career.json) | `personal-career` | Individual choices about work, study, relocation, self-employment and direction in life. |
| [Pricing Council](../councils/pricing.json) | `pricing` | Setting or changing price, packaging, charging metric, discounts and free offers. |
| [Product Strategy Council](../councils/product-strategy.json) | `product-strategy` | What to build, for whom, in what order, and what to stop, for a product with users or a clear target market. |
| [Red Team Council](../councils/red-team.json) | `red-team` | Attacking a favored plan to find how it fails before committing to it. |
| [SaaS Growth Council](../councils/saas-growth.json) | `saas-growth` | Growth choices for subscription software: acquisition, activation, retention, expansion and the move between self-serve and sales-led. |
| [Scientific Review Council](../councils/scientific-review.json) | `scientific-review` | Evaluating research claims, study designs, experiments and evidence-based choices. |
| [Startup Founders Council](../councils/startup-founders.json) | `startup-founders` | Company-level choices in an early venture: what to pursue, when to raise, whether to pivot, and how to spend limited founder time. |

## Create a council

Save this as `vendor-choice.json`:

```json
{
  "id": "vendor-choice",
  "name": "Vendor Choice Council",
  "purpose": "Choosing between suppliers for a service the company will depend on for a year or more.",
  "domains": ["operations", "negotiation", "risk-management"],
  "keywords": ["vendor", "supplier", "contract", "procurement"],
  "seats": [
    { "role": "Total cost", "candidates": ["skeptical-cfo", "unit-economist"], "required": true },
    { "role": "Failure and recovery", "candidates": ["reliability-engineer", "security-reviewer"], "required": true },
    { "role": "Terms and exit", "candidates": ["negotiation-strategist", "regulatory-counsel"] }
  ],
  "minSeats": 3,
  "maxSeats": 5,
  "selectionLogic": "Cost and failure come first, because they are the hardest to fix after signing.",
  "evidenceRequirements": ["Written quotes", "The exit clause"],
  "riskPriorities": ["Lock-in", "An outage with no fallback"],
  "criteria": [
    { "id": "fit", "label": "Fit", "description": "How well it does the job we need done.", "direction": "benefit", "weight": 40 },
    { "id": "total-cost", "label": "Total cost", "description": "Everything we pay over the contract, including migration.", "direction": "cost", "weight": 35 },
    { "id": "exit", "label": "Ease of exit", "description": "How cheaply we can leave.", "direction": "benefit", "weight": 25 }
  ],
  "debateStrategy": "Settle the total cost before arguing about features.",
  "deliverables": ["Chosen supplier", "Terms to negotiate"]
}
```

Then register it:

```sh
pnpm cli create-council --file vendor-choice.json
```

In Claude Code, `/hustings create-council <purpose>` guides you through the same file.

Rules:

- 2 to 12 seats, each with 1 to 6 candidates in order of preference.
- 3 to 11 criteria. Weights are relative, so they do not need to add up to 100.
- `direction` is `benefit` when 10 is best, and `cost` when 10 is worst. Hustings reverses cost scores. See [scoring](scoring.md).
- You cannot replace a built-in council. Use a new id.
- Saving a custom council again replaces it. Earlier versions are not kept, but past sessions keep the criteria they used.

### Which fields change behaviour

The engine uses `id`, `name`, `domains`, `keywords`, each seat's `role` and `candidates`, and `criteria`.

The [depth](architecture.md#depths) sets the number of seats, within these limits: `required` seats are always filled first, and the total stays between `minSeats` and `maxSeats`. If every seat is required, the council is seated exactly as listed and no challenger is swapped in.

Three fields shape the discussion. `evidenceRequirements` goes to each advisor, `debateStrategy` to the step that maps disagreements, and `riskPriorities` to the red team. `selectionLogic` and `deliverables` describe the council for people reading it and are not sent to a model.
