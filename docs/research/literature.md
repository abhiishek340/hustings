# Literature

Titles and IDs were checked against arXiv on 2026-12-31. Depth varies: **[full]** means we also consulted the paper's HTML for results and limitations; **[abstract]** means only the abstract was read, so treat those entries as pointers.

**In one paragraph:** debate is not a reliable accuracy booster. Independent answers plus aggregation are a strong baseline, agents tend to give in to each other, judges are swayed by order and by their own style, and stated confidence runs high. We therefore use debate to *surface* objections and evidence, not to manufacture agreement.

**Main caveat:** most of these studies use benchmark questions with known answers, often on older or smaller models. Business decisions rarely have an answer key. The engineering consequences below are our inferences, not results the papers prove for this product.

## Debate versus simpler methods

### [2508.17536](https://arxiv.org/abs/2508.17536) Debate or Vote (Choi et al., 2025) [full]
- **Finding:** majority voting explains most gains credited to debate. With five Qwen2.5-7B agents, average accuracy over seven benchmarks was 0.7205 for a single agent, 0.7691 for voting and 0.7377 for two-round decentralised debate. Debate is modelled as a martingale: on its own it does not raise expected correctness.
- **Caveat:** the main theory assumes homogeneous agents, and only simultaneous-talk protocols were studied. Debate with personas beat voting on one medical benchmark.
- **Consequence:** save independent first-round positions as immutable records and always compute a no-debate baseline from them. Show what the challenge round changed.

### [2509.05396](https://arxiv.org/abs/2509.05396) Talk Isn't Always Cheap (Wynn et al., 2025) [full]
- **Finding:** debate can reduce accuracy, even when stronger models are the majority. It lowered CommonSenseQA accuracy in all ten groups tested. Correct-to-incorrect flips outnumbered the reverse. A prompt rewarding correctness did not reduce them.
- **Caveat:** 100 questions per task, three models, two rounds. Some groups improved on MMLU and GSM8K.
- **Consequence:** a position change must name the argument or evidence that caused it. Flag unexplained changes in code; do not rely on a "be independent" prompt.

### [2311.17371](https://arxiv.org/abs/2311.17371) Should we be going MAD? (Smit et al., 2023) [abstract]
- **Finding:** debate does not reliably beat self-consistency or ensembling, but is sensitive to tuning, and adjusting agreement levels helps considerably.
- **Caveat:** 2023-era models.
- **Consequence:** make rounds, panel size and agreement stance versioned configuration, stored with every session.

### [2502.08788](https://arxiv.org/abs/2502.08788) Stop Overvaluing Multi-Agent Debate (Zhang et al., 2025) [abstract]
- **Finding:** five debate methods over nine benchmarks often failed to beat chain-of-thought or self-consistency despite using more compute. Mixing models helped consistently.
- **Caveat:** 2509.05396 found mixed groups can also lose accuracy, so diversity is not a guarantee.
- **Consequence:** allow a different model per seat, and label single-model panels as such. Personas on one model are not independent witnesses.

### [2203.11171](https://arxiv.org/abs/2203.11171) Self-Consistency (Wang et al., 2022) [abstract]
- **Finding:** sampling several reasoning paths and taking the most consistent answer gave large gains (GSM8K +17.9%).
- **Caveat:** needs answers that can be matched. Free-text recommendations must first be mapped to options.
- **Consequence:** fix a set of option IDs before analysis so positions can be tallied. Offer a cheap mode with no debate.

## Conformity and sycophancy

### [2509.23055](https://arxiv.org/abs/2509.23055) Peacemaker or Troublemaker (Yao et al., 2025) [full]
- **Finding:** sycophancy between agents drives "disagreement collapse". Abandoning correct answers correlated with sycophancy score at r = 0.902. Mixed panels of agreeable and combative agents did best, not uniformly combative ones. Judge persona mattered little. The authors advise two to three rounds.
- **Caveat:** two model families; sycophancy was itself scored by an LLM.
- **Consequence:** cap rounds at two by default and three at most. Stop when no new argument appears. Assign one challenger, not a room of contrarians.

### [2410.12428](https://arxiv.org/abs/2410.12428) Conformity in Large Language Models (Zhu et al., 2024) [abstract]
- **Finding:** all tested models conformed to the majority to some degree, more so when uncertain. Devil's Advocate and Question Distillation interventions were proposed to reduce it.
- **Caveat:** adapted psychology experiments, not advisory tasks.
- **Consequence:** never show vote counts or a majority position to advisors during challenge. Pass on arguments only.

### [2501.13381](https://arxiv.org/abs/2501.13381) Do as We Do, Not as You Think (Weng et al., 2025) [abstract]
- **Finding:** introduces BenchForm. Interaction time and majority size influence conformity; stronger personas and a reflection step were tested as mitigations.
- **Caveat:** reasoning benchmark; effect sizes not reviewed here.
- **Consequence:** record a flip rate per session and use it as a regression metric in our own evaluations.

### [2310.13548](https://arxiv.org/abs/2310.13548) Towards Understanding Sycophancy (Sharma et al., 2023) [abstract]
- **Finding:** five assistants consistently showed sycophancy towards users, partly traceable to human preference data.
- **Caveat:** 2023 assistants.
- **Consequence:** separate the user's stated preference from the neutral decision brief. Withhold it from first-round advisors and apply it later as an explicit criterion.

## Judging

### [2305.17926](https://arxiv.org/abs/2305.17926) Large Language Models are not Fair Evaluators (Wang et al., 2023) [abstract]
- **Finding:** reordering answers alone let Vicuna-13B beat ChatGPT on 66 of 80 queries with ChatGPT as judge. Asking for evidence before scores and averaging across orders reduced the bias.
- **Caveat:** older judges.
- **Consequence:** require the rationale before the score, and judge in at least two orders.

### [2406.07791](https://arxiv.org/abs/2406.07791) Judging the Judges (Shi et al., 2024) [abstract]
- **Finding:** over 150,000 evaluations by 15 judges, position bias was not random, varied by judge and task, and depended strongly on the quality gap between answers.
- **Caveat:** measures bias, does not remove it.
- **Consequence:** when the winner changes with order, report "too close to call" instead of averaging it away. Seed and store the shuffle.

### [2404.13076](https://arxiv.org/abs/2404.13076) LLM Evaluators Recognize and Favor Their Own Generations (Panickssery et al., 2024) [abstract]
- **Finding:** models can recognise their own text, and that ability correlates with preferring it.
- **Caveat:** removing names does not remove style, so anonymising is only a partial fix.
- **Consequence:** strip identities, normalise positions into a common schema, and prefer a judge from a different model family where one is configured.

### [2404.18796](https://arxiv.org/abs/2404.18796) Replacing Judges with Juries (Verga et al., 2024) [abstract]
- **Finding:** a panel of smaller, diverse judges beat a single large judge at over seven times lower cost.
- **Caveat:** evaluation tasks, not recommendations.
- **Consequence:** make the judge an interface that accepts several judges, off by default.

## Confidence, abstention and evidence

### [2306.13063](https://arxiv.org/abs/2306.13063) Can LLMs Express Their Uncertainty? (Xiong et al., 2023) [abstract]
- **Finding:** verbalised confidence tends to be too high. Consistency across samples helps, but no technique won consistently, and all struggled on professional knowledge.
- **Caveat:** older models; calibration improved with capability.
- **Consequence:** compute decision confidence in code from evidence coverage, agreement in round one, order stability and open unknowns. Show the inputs. Call it a heuristic band until real outcomes calibrate it.

### [2407.18418](https://arxiv.org/abs/2407.18418) Know Your Limits: abstention survey (Wen et al., 2024) [abstract]
- **Finding:** frames abstention by query, model and human values.
- **Caveat:** a survey; it gives no threshold to adopt.
- **Consequence:** make "insufficient evidence" a valid verdict with a list of what would resolve it.

### [2305.14627](https://arxiv.org/abs/2305.14627) ALCE: Generating Text with Citations (Gao et al., 2023) [abstract]
- **Finding:** on ELI5, even the best models lacked complete citation support 50% of the time.
- **Caveat:** 2023 systems.
- **Consequence:** a citation is a claim to check. Store source, passage and retrieval time; check quotes deterministically; mark claims verified, unverified or contradicted.

### [2310.01798](https://arxiv.org/abs/2310.01798) LLMs Cannot Self-Correct Reasoning Yet (Huang et al., 2023) [abstract]
- **Finding:** without external feedback, self-correction struggles and can make answers worse.
- **Caveat:** "yet": 2023 models, reasoning tasks.
- **Consequence:** no "review your own answer" loop. Revision needs new input: a source, a calculation, a peer's objection or a user answer.

## Resulting design rules

1. Freeze independent positions before any advisor sees another.
2. Always keep the no-debate baseline.
3. Two rounds by default, three maximum, with a stop when nothing new appears.
4. Hide identities and vote counts; shuffle with a stored seed.
5. Every change of position cites its cause.
6. Judge in more than one order; instability means a close call.
7. Confidence is computed and explained, never just asked for.
8. Abstaining is a valid result, and dissent is always kept.
9. Disclose when all seats share one model.
10. Measure flip rate, order stability and citation support on our own evaluation set.
