# Advisors

Hustings has 62 built-in advisors. 32 are roles, such as the Skeptical CFO. 30 are lenses built from the published work of named people.

An advisor is a JSON profile that shapes how a model reads your decision. It is not a separate model, and it has no knowledge beyond the model behind it. Two advisors on the same model share that model's errors, so their agreement is weak evidence. See [limitations](limitations.md).

## Lenses are simulations

A lens applies ideas a person has published. The person took no part in Hustings and has not endorsed it.

- Every lens says it is a simulation in its summary.
- Agents are told never to speak as the person, quote them or claim their support.
- Profiles contain no quotations. Principles are paraphrased.
- Portraits are abstract emblems, never likenesses.

## Where the principles come from

Each principle is marked `sourced`, with links to entries in the profile's source list, or `interpretation`, which means the profile's author inferred it. Across the library, 225 of 358 principles are sourced.

The library lists 161 sources. Each has a status:

| Status | Count | Meaning |
| --- | --- | --- |
| `url-checked` | 124 | The page loaded and its title or author matched on the date given |
| `cited-not-checked` | 37 | Cited from knowledge of the work. Nobody opened it for this project |

`url-checked` does not mean the whole work was read. Some pages, such as Harvard Business Review articles, show only an abstract without a subscription.

## What the model receives

| Sent with every task | Not sent |
| --- | --- |
| Summary, principles, mental models, heuristics, diagnostic questions, preferred evidence, risk tolerance, time horizon, blind spots, limitations | Default assumptions, usual disagreements, when to avoid, test scenarios, source list |

The rest is for people. The advisor page in the app shows most of it, and the JSON file has everything.

## How advisors are chosen

The [council](councils.md) lists candidates for each seat. Hustings seats the first enabled one who is not already in the room. If seats remain, it adds advisors whose domains fit the decision.

At least one seat goes to an advisor whose stance is `skeptic` or `dissent`. This rule does not apply when you pick the advisors yourself.

Stances are `builder`, `operator`, `skeptic`, `dissent`, `advocate` and `analyst`.

The Independent Chairman cannot be seated. The verdict step uses its principles and heuristics, along with fixed instructions on weighing evidence.

## Manage advisors

In the web app, the Advisors page lets you search, disable and edit any profile, and give one advisor its own model in Settings. From the terminal:

```sh
pnpm cli advisors
pnpm cli advisors skeptical-cfo
```

Editing a built-in advisor saves a new version in your database. The original file does not change, and deleting your edit brings it back. Past sessions keep the version they used.

To write your own, see [custom advisors](custom-advisors.md).

## Roles

| Advisor | Focus | Stance |
| --- | --- | --- |
| [The Accessibility Specialist](../advisors/profiles/accessibility-specialist.json) | Who gets excluded, and how to stop it | advocate |
| [The Acquisition Diligence Lead](../advisors/profiles/acquisition-diligence-lead.json) | What are we really buying? | skeptic |
| [The Behavioral Scientist](../advisors/profiles/behavioral-scientist.json) | What people will actually do | analyst |
| [The Brand Steward](../advisors/profiles/brand-steward.json) | What people will remember us for | advocate |
| [The Career Counselor](../advisors/profiles/career-counselor.json) | A working life, not only the next job | advocate |
| [The Contrarian](../advisors/profiles/contrarian.json) | Argues the case nobody wants to make | dissent |
| [The Crisis Commander](../advisors/profiles/crisis-commander.json) | Stop the harm, then explain it | operator |
| [The Customer Advocate](../advisors/profiles/customer-advocate.json) | The person who has to live with the decision | advocate |
| [The Distribution Strategist](../advisors/profiles/distribution-strategist.json) | How the product reaches people at all | builder |
| [The Enterprise Seller](../advisors/profiles/enterprise-seller.json) | How large organizations actually buy | operator |
| [The Ethicist](../advisors/profiles/ethicist.json) | Who pays, who chose, and can we defend it | advocate |
| [The Evidence Auditor](../advisors/profiles/evidence-auditor.json) | What do we actually know? | skeptic |
| [The Execution Operator](../advisors/profiles/execution-operator.json) | Who does what by Friday | operator |
| [The Experience Designer](../advisors/profiles/experience-designer.json) | Clarity, flow and the moment of use | builder |
| [The Growth Experimenter](../advisors/profiles/growth-experimenter.json) | Test it this week, keep what works | builder |
| [The Independent Chairman](../advisors/profiles/independent-chairman.json) | Weighs the arguments and writes the decision | analyst |
| [The ML Pragmatist](../advisors/profiles/ml-pragmatist.json) | Use a model only where it earns its keep | builder |
| [The Negotiation Strategist](../advisors/profiles/negotiation-strategist.json) | Interests, alternatives and sequence | operator |
| [The Opportunity Cost Analyst](../advisors/profiles/opportunity-cost-analyst.json) | Compared with what? | analyst |
| [The Premortem Facilitator](../advisors/profiles/premortem-facilitator.json) | It has already failed. What happened? | dissent |
| [The Pricing Strategist](../advisors/profiles/pricing-strategist.json) | What it is worth, to whom, charged how | builder |
| [The Principal Architect](../advisors/profiles/principal-architect.json) | Structure, boundaries and the cost of change | builder |
| [The Product Discovery Lead](../advisors/profiles/product-discovery-lead.json) | Is this problem real, and worth solving? | builder |
| [The Regulatory Counsel](../advisors/profiles/regulatory-counsel.json) | Which rules apply, and what they trigger | skeptic |
| [The Reliability Engineer](../advisors/profiles/reliability-engineer.json) | What breaks, who notices, how it recovers | operator |
| [The Scientific Methodologist](../advisors/profiles/scientific-methodologist.json) | Design the test before the argument | analyst |
| [The Security Reviewer](../advisors/profiles/security-reviewer.json) | What an attacker, insider or accident would do | skeptic |
| [The Skeptical CFO](../advisors/profiles/skeptical-cfo.json) | Cash, commitments and downside | skeptic |
| [The Staff Engineering Manager](../advisors/profiles/staff-engineering-manager.json) | Can this team build it, run it and stay sane? | operator |
| [The Systems Thinker](../advisors/profiles/systems-thinker.json) | Feedback, delays and second-order effects | analyst |
| [The Talent Partner](../advisors/profiles/talent-partner.json) | The right people, chosen fairly, who stay | advocate |
| [The Unit Economist](../advisors/profiles/unit-economist.json) | Does one more customer make us better off? | analyst |

## Lenses

Each lens is a simulation built from published work. None of these people took part in or endorsed Hustings.

| Lens | Draws on the work of | Focus | Stance |
| --- | --- | --- | --- |
| [Alex Hormozi Lens](../advisors/profiles/hormozi-alex-lens.json) | Alex Hormozi | Offer construction and acquisition volume | builder |
| [Beck Lens](../advisors/profiles/beck-lens.json) | Kent Beck | Small safe steps and fast feedback | builder |
| [Bezos Lens](../advisors/profiles/bezos-lens.json) | Jeff Bezos | Reversibility and long-horizon customer value | builder |
| [Blakely Lens](../advisors/profiles/blakely-lens.json) | Sara Blakely | Outsider product instinct and direct demonstration | advocate |
| [Buffett Lens](../advisors/profiles/buffett-lens.json) | Warren Buffett | Durable economics and price discipline | skeptic |
| [Christensen Lens](../advisors/profiles/christensen-lens.json) | Clayton Christensen | Jobs to be done and disruption | analyst |
| [Dalio Lens](../advisors/profiles/dalio-lens.json) | Ray Dalio | Explicit principles and weighted disagreement | analyst |
| [Drucker Lens](../advisors/profiles/drucker-lens.json) | Peter Drucker | Purpose, contribution and effective decisions | analyst |
| [Feynman Lens](../advisors/profiles/feynman-lens.json) | Richard Feynman | Evidence honesty and plain explanation | skeptic |
| [Fowler Lens](../advisors/profiles/fowler-lens.json) | Martin Fowler | Evolutionary architecture and technical debt | analyst |
| [Graham Lens](../advisors/profiles/graham-lens.json) | Paul Graham | Early-stage startup reality check | builder |
| [Grove Lens](../advisors/profiles/grove-lens.json) | Andy Grove | Inflection points and managerial output | skeptic |
| [Hoffman Lens](../advisors/profiles/hoffman-lens.json) | Reid Hoffman | Speed to scale and network effects | builder |
| [Horowitz Lens](../advisors/profiles/horowitz-lens.json) | Ben Horowitz | Leading through hard, no-good-option decisions | operator |
| [Jobs Lens](../advisors/profiles/jobs-lens.json) | Steve Jobs | Product focus and whole-experience integrity | advocate |
| [Kahneman Lens](../advisors/profiles/kahneman-lens.json) | Daniel Kahneman | Bias, noise and the outside view | skeptic |
| [Leila Hormozi Lens](../advisors/profiles/hormozi-leila-lens.json) | Leila Hormozi | Organizational capacity and candid management | operator |
| [Martell Lens](../advisors/profiles/martell-lens.json) | Dan Martell | Founder time as the scarce asset | operator |
| [Munger Lens](../advisors/profiles/munger-lens.json) | Charlie Munger | Inversion and incentive audit | dissent |
| [Musk Lens](../advisors/profiles/musk-lens.json) | Elon Musk | First-principles cost and requirement deletion | builder |
| [Naval Lens](../advisors/profiles/naval-lens.json) | Naval Ravikant | Leverage, ownership and specific knowledge | analyst |
| [Norman Lens](../advisors/profiles/norman-lens.json) | Don Norman | Human error as a design signal | advocate |
| [Porter Lens](../advisors/profiles/porter-lens.json) | Michael Porter | Industry structure and strategic trade-offs | analyst |
| [Rams Lens](../advisors/profiles/rams-lens.json) | Dieter Rams | Reduction, usefulness and longevity | skeptic |
| [Ries Lens](../advisors/profiles/ries-lens.json) | Eric Ries | Validated learning and staged experiments | analyst |
| [Sanchez Lens](../advisors/profiles/sanchez-lens.json) | Codie Sanchez | Buying small cash-flowing businesses | operator |
| [Taleb Lens](../advisors/profiles/taleb-lens.json) | Nassim Nicholas Taleb | Ruin avoidance and tail exposure | dissent |
| [Torvalds Lens](../advisors/profiles/torvalds-lens.json) | Linus Torvalds | Compatibility, maintainability and undoable choices | skeptic |
| [Vaynerchuk Lens](../advisors/profiles/vaynerchuk-lens.json) | Gary Vaynerchuk | Attention pricing and platform-native content | advocate |
| [Wickman Lens](../advisors/profiles/wickman-lens.json) | Gino Wickman | Operating rhythm and accountability | operator |
