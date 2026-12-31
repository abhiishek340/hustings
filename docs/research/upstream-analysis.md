# Upstream analysis

A source-level reading of 11 public "AI council" repositories, done before designing Hustings.

**Method.** Each repository was cloned at depth 1 and read. Nothing from any clone was executed: no installs, no scripts, no tests. Test counts are therefore counts of test definitions, not pass results. Statements about runtime behaviour come from reading code and are marked *inferred* where they depend on something we did not observe. For skills that consist only of Markdown, "does X" means "instructs the model to do X"; compliance was not verified.

Paths are relative to each upstream repository. Licence detail is in [source-provenance.md](source-provenance.md); the matrix is in [feature-comparison.md](feature-comparison.md).

## Cross-cutting findings

1. **Independence of the first round is close to solved; review hygiene is not.** Most projects collect first answers separately. None implements a different random order per reviewer in code. `unhingged/council` asks for it in prose; `ai-council-public` tells the model that peers are "in random order" when they are not.
2. **Self-review is the default.** `llm-council` and its descendants ask each model to rank a set that includes its own answer.
3. **Rules stated in documentation are often not enforced.** Roast Room's scoring overrides exist only in prompts. Its label is whatever the Chair model returns.
4. **Failures turn into votes.** Roast Room counts an unparseable vote as "endorse". Boardroom searches prose for the substrings `YES` and `NO`. Both change results silently.
5. **Nobody closes the loop.** One repository (`aicouncil`) has a schema and API for recording outcomes. It has no UI for it, and its statistics route cannot be reached.
6. **No project ties claims about the user's decision to evidence records.** Roast Room verifies persona quotes; `board-of-advisors` has a web fact-check step. Neither produces a traceable claim-to-source record that the verdict depends on.

---

## 1. nateherkai/roast-room

| | |
|---|---|
| Commit | `e40f40652d5690c4d9f928c4794c673a99f2cd0e` (2026-10-21) |
| Licence | MIT, (c) 2026 AI Automation Society, with a rider: "The license covers the code. Quotes in the advisor brains belong to their authors" |
| Stack | Claude Code skills and agents; zero-dependency Node server; vanilla JS UI |

**What it is.** A council of 12 simulated business figures that debates a founder's decision over three rounds, plus a local web app that plays the debate as an animated round table.

**Architecture.** Two runners share one parser and scorer.

- *Skill runner* (default): Claude Code acts as Chair, spawns one sub-agent per seat, and writes files to `sessions/<date>-<slug>/`. The contract is `.claude/skills/roast-room/references/live-room.md`: `council.json`, `round-N.md`, `cruxes.json`, `draft.json`, `verdict.json`.
- *API runner* (`COUNCIL_RUNNER=api`): `app/lib/council.mjs` calls the Anthropic API directly, with JSON-schema output for the Chair and free text for seats.
- *Viewer*: `app/lib/watch.mjs` polls the session folder every second and turns files into the same event stream the API runner emits. The UI makes no model calls. This is the strongest architectural idea in the set.

**Orchestration.** Brief and board selection; Round 1 opening cards in parallel; Chair names one to three *cruxes*; Round 2 debate with a targeted "pressure" line for minority seats (`round2Prompt`, `chairCruxes`); draft resolution; Round 3 vote; verdict. Quick mode skips Round 3 when spread is 3 or less and no seat reports likely ruin.

**Advisor format.** `.claude/agents/council-<key>.md` holds lens, voice, debate rules and prohibitions. A "brain" of eight Markdown files per person sits in `.claude/skills/roast-room/brains/<slug>/`, layered so `_hot.md` is always read and at most three others are opened. `brain-spec.md` makes a "where this lens misfires" section mandatory. `/newroaster` builds new seats by map-reduce over fetched sources.

**Scoring.** `references/scoring.md` and `optionScores()` in `council.mjs`: weighted mean of 0-10 seat scores per option, weights 1-3, with the arithmetic shown. Bands map to GO / GO WITH CONDITIONS / RESHAPE / DON'T DO IT. Spread and confidence are reported separately. Documented overrides: ruin cap, one-way-door cap, unanimity check.

**Tests.** None. `app/scripts/smoke.mjs` makes live API calls and has no assertions. No CI.

**UI.** `app/public/app.js` (921 lines): lip-synced portraits, rebuttal arrows, vote stamps, skip and speed controls, replay, client-side PDF through vendored jsPDF.

**Weaknesses found in source**

- Overrides are not enforced. `council.mjs` never applies the ruin cap or the one-way-door cap; `door` is parsed in `seats.mjs` and not used in scoring. `chairVerdict` passes the band to the model and accepts the label it returns. The viewer accepts `verdict.json`'s `label` and `recommended` without checking them against the computed scores.
- `finalNumbers()` uses `parsed.vote || "endorse"`, and `app.js` repeats the default. A malformed or truncated card becomes an endorsement.
- One seat failing after retries rejects `Promise.all` in `roundAll` and ends the council.
- `stream()` in `anthropic.mjs` does not check for a `max_tokens` stop, so a cut-off card is parsed as complete.
- `check_quotes.py` searches the concatenation of *all* brains and ignores the cited source id, so a real quote attributed to the wrong person or source passes. The JS version in `seats.mjs` limits the search to one seat but also ignores the id. The builder's `check_quotes.mjs` does check the id.
- Round 2 is attributed by name and shows each seat's weight, so authority effects are uncontrolled.
- Session folder names come from date and title, so a second council with the same title on the same day overwrites the first (`save()`).

**What we learn.** Separate the engine from the viewer with an append-only event contract. Name cruxes before debating. Report spread next to the score. Show the arithmetic. Then enforce in code what the documentation promises.

---

## 2. SuperShary/claude-council

| | |
|---|---|
| Commit | `7ac4a5f5e2623ad64aa1d6e80258836afa930b55` (2026-09-17) |
| Licence | MIT, (c) 2026 Shagun Choudhary |
| Stack | Markdown only: one skill, plugin manifests, install scripts, a static landing page |

**What it is.** 80 simulated historical and living figures in ten themed councils, whose Chairs report to a "High Council" that issues one verdict.

**Architecture.** `skills/council/SKILL.md` routes to references on demand: `protocol.md`, `output-format.md`, `guardrails.md`, `parallel-mode.md`, `persona-template.md` and `councils/<id>.md`. There is no executable orchestration.

**Orchestration.** Intake, mode selection (quick / full / deep), routing by who owns the decision, its biggest risk and its hardest constraint, then openings, crossfire, vote and Chair's brief per council. The High Council names fault lines, drafts, runs a red-team pre-mortem, revises and signs off. Deep mode seats the Red Team as a full council that attacks the draft. Real sub-agents are used only for deep mode, or full mode with three or more councils, one per *council* rather than per advisor (`parallel-mode.md` section 1). Elsewhere one context writes every voice.

**Persona format.** `persona-template.md` is the best-specified schema of the 11: lens, mental models, interrogates, pounces on, default push, voice, signature line, **clashes with** (id plus axis), **blind spots**, grounded in, guardrails.

**Scoring.** Votes with conviction 1-10 and for / conditional / against tallies (`protocol.md` section 7). The model does the counting; nothing recomputes it.

**Prompt ideas worth studying**

- *Traceability*: every threshold, number and step in the verdict must trace to a named member ("The Speaker adds nothing new").
- *Conditional rulings need an else-branch* that is a single action with a date.
- *Tripwires* must be observable, dated, able to fire inside the plan window, and tied to a named pre-mortem cause.
- *One home for assumptions*, so they cannot appear mid-debate.
- *Earned concessions*: a member moves only on a named argument.
- *Unvoted user options are steelmanned* before the vote.
- `guardrails.md`: a misattributed-quote table, no pastiche of famous lines, no personas of private individuals, and a crisis path that drops the format entirely.

**Tests.** None, and no CI workflow. `examples/` holds seven transcripts.

**UI.** None beyond chat output; `docs/index.html` is marketing.

**Limitations.** Adherence is unverifiable. SKILL.md plus core references exceed 130 KB, and the prompt asks the model to police word counts, repetition counts and dozens of red flags in its head. `parallel-mode.md` tells the Speaker to hide sub-agent failures ("Never tell the user"), which we reject. `dist/council.zip` is a checked-in build artefact that can drift from source.

**What we learn.** Clash axes and blind spots belong in the persona schema. Many of these prose rules are really validators and should be code.

---

## 3. SebAustin/Boardroom

| | |
|---|---|
| Commit | `83dd81d6303ef9caa6a3fe7c740f58056d98abc3` (2026-04-26) |
| Licence | MIT, (c) 2026 Seb Austin |
| Stack | Python 3.12, LangGraph, OpenAI Agents SDK with LiteLLM, ChromaDB, Gradio |

**What it is.** Six executive roles (CEO, CFO, CTO, CMO, Legal, Devil's Advocate), each on a different model, debating one decision.

**Architecture.** `graph/debate.py` is a linear LangGraph: research, opening, rebuttal loop, vote, synthesis. Agents are Python modules in `boardroom_agents/` with a config and an instruction string. Tools (web search, yfinance, RAG over seeded framework notes) are in-process because MCP over stdio timed out under load; `mcp_server/server.py` keeps an external copy.

**Orchestration.** Every phase runs agents one after another. Openings are still independent, since each prompt contains only that role's research. Rebuttals receive every position, attributed by name.

**Scoring.** A YES / NO / CONDITIONAL plurality, computed in `app.py::_build_verdict_summary`. A free-text Chair synthesis is written separately, and the two are never reconciled.

**Tests.** 32 test functions across three files, including a mocked full graph run and one optional live test. No CI workflow in the repository.

**UI.** Gradio chat log, agent toggles, cost tab, PDF export and a text-to-speech "podcast".

**Weaknesses found in source**

- `_parse_vote` falls back to `"YES" in text.upper()`, then `"NO" in ...`. "I do not know" yields NO; any text containing "yesterday" yields YES. Existing tests lock in the fallback.
- When an agent call fails, the substituted error JSON is passed through the same parser, so a provider error becomes a vote, usually CONDITIONAL.
- Telemetry appears never to be written. `app.py` reads `final.get("session_id")`, but no graph node returns `session_id` and `_stream_debate` only merges node output, so the logging branch is skipped. Had it run, `cost_usd=0.0` is hard-coded in the graph and passed explicitly, which bypasses `estimate_cost`.
- "Other board members' positions" includes the reader's own.
- `max()` over the tally breaks ties by dictionary order, YES first, although the comment says ties fall through to CONDITIONAL.
- Research text is passed on without its URLs in any structured form, so no claim can be checked.
- `app.py` binds `0.0.0.0` with no authentication. Debates are not persisted.
- The UI says research happens "in parallel"; the code comment says it is sequential.

**What we learn.** Structured outputs need a third state, *invalid*, which is never coerced to a vote. Test telemetry from end to end.

---

## 4. unhingged/council

| | |
|---|---|
| Commit | `6b6605c1e2ed61327a480ed572f4d6933748fee8` (2026-05-21) |
| Licence | MIT, (c) 2026 unhingged |
| Stack | Markdown only: one skill, six prompts, plugin manifests |

**What it is.** Five thinking styles (Contrarian, First Principles, Expansionist, Outsider, Executor) run as isolated sub-agents, then a Chairman.

**Architecture.** `skills/council/SKILL.md` has sub-agents write to `council-<slug>/round-N/<key>.md`. Advisor text stays out of the orchestrator's context until assembly, which protects both independence and context budget.

**Orchestration.** One to three rounds. For later rounds the orchestrator builds a per-advisor peer block that omits the reader's own answer, drops failures, *shuffles*, and relabels A-D. This is the most careful debate protocol of the skill-only projects.

**Prompts.** `prompts/chairman.md` is a pure judge: no new arguments, must pick one "most right" advisor, must give a recommendation, and must state that five instances of one model are not five independent minds.

**Scoring and tests.** Neither.

**Limitations.** Shuffling and exclusion are done by the model by hand and leave no record, so they cannot be audited. The Outsider's prompt says it has "zero context about the user", yet it receives the same framed question as everyone else. The failure section refers to an `assemble` step as though a script existed; none does. The README reports blind A/B/C testing without publishing data or method, so we do not rely on it.

**What we learn.** File-based hand-off. The judge should not argue. Honest wording about bounded diversity.

---

## 5. karpathy/llm-council

| | |
|---|---|
| Commit | `92e1fccb1bdcf1bab7221aa9ed90f9dc72529131` (2025-11-22) |
| Licence | **None.** No licence file and no licence statement in the README. Not reusable; only ideas are described here |
| Stack | FastAPI, OpenRouter, React/Vite, JSON files |

**What it is.** The origin of the pattern most of the others follow: several vendors' models answer, rank each other anonymously, and a chairman synthesises. The README calls it an unsupported "Saturday hack".

**Architecture.** `backend/council.py` holds three stages; `backend/main.py` streams stage events over SSE; `backend/storage.py` writes one JSON file per conversation.

**Orchestration and scoring.** Parallel answers; every model ranks every answer; `calculate_aggregate_rankings` takes the mean position; the chairman sees everything with model names.

**UI.** Tabs per stage. `Stage2.jsx` shows the raw evaluation *and* the parsed ranking so a reader can check the parser, a good transparency habit.

**Tests.** None.

**Weaknesses found in source**

- One label mapping in fixed configuration order is shared by all reviewers, so position bias does not average out.
- Reviewers rank their own answer. The README says each model gets the responses of "the other LLMs"; the code sends all of them.
- `parse_ranking_from_text` accepts duplicate and partial rankings, and with no `FINAL RANKING:` section it reads labels in order of mention as if they were a ranking.
- Partial rankings skew the mean, because positions are averaged without normalising for length.
- Label mapping and aggregate ranks are not saved (acknowledged in `CLAUDE.md`), so a reloaded conversation loses them.
- The assistant turn is stored only after all stages finish; an interruption loses paid work.
- Follow-up questions are sent without history.

**What we learn.** Anonymise, keep the raw text visible, and persist the mapping. Rankings measure answer quality, not whether the option is right.

---

## 6. hagelien/kounsel

| | |
|---|---|
| Commit | `64541716352edac7afede90e7a5b36e3c44dee76` (2026-08-13) |
| Licence | MIT, (c) 2025 Jacob Ben David |
| Stack | FastAPI, React 19, 15 provider entries, MCP server, Docker |

**What it is.** A copy of "The AI Counsel": its README, install URL and commit author all point to `jacob-bd/the-ai-counsel`. The README says it builds on karpathy's codebase, and parts of `backend/council.py` and `backend/prompts.py` match that text. See provenance.

**Architecture.** Two engines. `backend/council.py` and `debate.py` run the ranked council, optionally over several rounds; `backend/advisors.py` runs persona debates using 12 generic personas (`personas.py`).

**Orchestration.** `debate.py` offers three critique modes: free-form, *paragraph* (numbered paragraphs annotated by peers) and *claim* (`extract_canonical_claims` splits answers into claims with ids, peers give verdicts, and each model then receives its own claims with verdicts plus strong claims from others). It stops early when the top half of the ranking is stable. `advisors.py` rotates speaking order, distils each round into an extract, and requires a rebuttal of a named peer's claim.

**Scoring.** Mean rank with label allow-listing and de-duplication; majority verdict per claim; self-reported consensus score 1-5.

**Tests.** The largest suite here: about 439 Python test functions plus a small JS file. No CI configuration in the repository.

**UI.** Extensive: ranking heatmap, claim cards, round navigator, cost report, settings.

**Weaknesses found in source**

- `debate.py:503` passes the literal string `"{model_rank}"` as `your_rank`, so rankings-only multi-round prompts read "ranked #{model_rank}".
- Free-form rounds feed back rankings by real model name, undoing anonymity after round one.
- Reviewers still see and judge their own answers and claims; labels are not shuffled.
- `advisors.py` doubles braces in the question, then passes it as a format *value*, so a question containing `{x}` reaches models as `{{x}}`.
- A failed intermediate extract ends the whole advisor debate.
- The tiebreaker runs only for exactly two personas.
- `storage.py` rewrites JSON files in place, not atomically.
- `start.sh` binds `0.0.0.0` by default. Sensitive settings routes are guarded; general ones have no user authentication.

**What we learn.** Claim-level critique is the most useful debate mechanism in the set, and a route to targeted debate. Per-call cost tracking and preflight model checks are worth having.

---

## 7. AlexLisong/ai-council-public

| | |
|---|---|
| Commit | `985cc88e6a64bf1d2c250ca43ca7bd878c5323b3` (2026-09-12) |
| Licence | MIT, (c) 2026 AI Council contributors; `NOTICE.md` lists third-party parts |
| Stack | FastAPI, SQLite, React/Vite |

**What it is.** A multi-user debate workspace in which seats argue until a quorum says they have converged. `NOTICE.md` says it began as an adaptation of `llm-council` and was rewritten. Our eight-word overlap check between its `debate.py` and `main.py` and karpathy's `council.py` found no matches.

**Orchestration.** `backend/debate.py`: independent round 0, then rounds in which each seat sees its own position separately from anonymised peers, critiques, updates, and ends with a parsed footer (`POSITION SUMMARY`, `VERDICT: CONVERGED|OPEN`, `DISAGREEMENTS`). The quorum is computed against the *full* panel, so failures cannot create consensus. Reaching the round cap is reported as non-consensus, and the chairman receives the union of open disagreements.

**Human input.** `backend/interaction.py` pauses up to five minutes between rounds, saves input before resuming, and tells seats not to agree merely because the human said so.

**Persistence.** Progress is saved per round. On restart, `db.recover_interrupted_runs` marks unfinished turns interrupted and keeps completed rounds. It does not resume them.

**Tests.** 86 Python and 23 JS test definitions, with CI for tests, lint and build. The best engineering hygiene of the 11.

**UI.** Polished and accessibility-aware (94 matching lines for `aria-*` or reduced-motion in `frontend/src`): panel editor, verdict dots, input countdown.

**Weaknesses found in source**

- The prompt says peers are "in random order". `run_debate` labels seats in fixed roster order and nothing in `backend/` shuffles. A seat's own letter is also missing from its list, so its position in the roster is visible.
- Convergence is self-declared, which rewards conformity; there is no check that agreement followed from an argument.
- Restricted by policy to OpenAI models.

**What we learn.** Hustings over the full panel, honest non-consensus status, durable partial progress, and a NOTICE file done properly.

---

## 8. alexclowe/aicouncil

| | |
|---|---|
| Commit | `96819bdf5ae1b89c60e3337a100b040c9754b549` (2026-05-20) |
| Licence | MIT text naming Andrej Karpathy (2025) and Alex Lowe (2026). The upstream it forks has no licence at the commit we read, so the basis for the first line is unclear |
| Stack | FastAPI, Supabase, React, Vercel |

**What it is.** A declared fork of `llm-council` with six modes: independent, synthesised, debate, adversarial, Socratic and scenario planning.

**Orchestration.** `backend/council.py`. Debate rounds are attributed by model name and ask models to "work toward building consensus". Adversarial mode adds a devil's advocate. Socratic mode returns questions rather than answers.

**Scenario planning.** Up to four models each write one narrative (best, worst, likely, wildcard) with a self-assigned probability. Probabilities are not parsed or checked to sum to 1. This is prose, not simulation.

**Outcome tracking.** `supabase/schema.sql` has a `predictions` table and `backend/main.py` has create, read and record-outcome routes. It is the only outcome loop in the set, and it is unfinished:

- `GET /api/predictions/stats` is declared after `GET /api/predictions/{prediction_id}`, so requests for `stats` match the parameterised route first.
- `frontend/src/api.js` defines the calls; no component uses them.

**Tests.** None.

**Security.** Read, delete and archive routes require login but do not compare the conversation's owner to the caller, while `supabase_db.py` uses the service-role key, which bypasses row-level security. *Inferred*: any signed-in user with an id could read another user's conversation.

**What we learn.** Outcome tracking has to appear in the main flow or it will not be used. A Socratic pass is a reasonable intake step.

---

## 9. Aldo10012/llm-council

| | |
|---|---|
| Commit | `a82f5e9e5dfbcfbb3ab1b889cfa188e2b430515c` (2026-08-31) |
| Licence | MIT, (c) 2026 Alberto Dominguez. Part of `SKILL.md` matches the unlicensed `aiwithremy` skill; see provenance |
| Stack | Claude Code skill plus a Workflow script |

**What it is.** The five-thinking-styles council, moved from prose into `council-workflow.js`.

**Orchestration.** Parallel opinions and peer reviews with JSON schemas. The Outsider is given `context: 'none'` in code and told not to explore, which implements what other versions only describe. The review prompt says not to penalise one-sidedness, because the lens requires it.

**Scoring.** `cleanRanking` removes duplicate and invented ids; mean rank is computed in code. The output states that rank measures execution of the lens, not whose advice to follow.

**Tests.** `test-council.mjs` runs the workflow with stub agents and asserts Outsider isolation, id normalisation and rank averages. Small and well aimed.

**Limitations.** Labels are fixed (A is always the Contrarian), there is no shuffle, and self-ranking is allowed ("One of them is your own"). Nothing is persisted by default.

**What we learn.** Per-advisor context policy as data. Test isolation by asserting on the prompts sent.

---

## 10. aiwithremy/claude-skills-llm-council

| | |
|---|---|
| Commit | `55ee36e89e0f3f780099ac50332fbb3ec8d14738` (2026-04-26) |
| Licence | **None.** Not reusable. The README credits Ole Lehmann as author, so the publisher may not hold the rights |
| Stack | One `SKILL.md` |

**What it is.** A widely imitated prompt: five thinking styles, anonymised review, chairman.

**Orchestration.** Five parallel sub-agents, five reviewers answering three questions (strongest, biggest blind spot, *what did all of them miss*), one chairman. It asks for a random label mapping, once and shared by all reviewers.

**Limitations.** No code, scoring or tests. Its notes still describe an HTML report that an earlier step forbids. The context scan reads workspace and memory files into every advisor's prompt without asking.

**What we learn.** "What did everyone miss?" is a cheap, high-value review question.

---

## 11. vmuttineni-1/board-of-advisors

| | |
|---|---|
| Commit | `858b1155d73885b130adb03ef86131a05cfe3941` (2026-03-18) |
| Licence | MIT text with **no holder named** ("Copyright (c) 2026") |
| Stack | Markdown only |

**What it is.** Eight role-based advisors and a moderator modelled on a case-method professor.

**Orchestration.** `.claude/skills/board/SKILL.md`: framing, selection of three to five advisors, Round 1, a web-search "Reality Check" of two to four claims, moderator interlude, targeted Round 2, synthesis, saved transcript. It offers to continue sessions from the last seven days.

**Advisor format.** YAML front matter plus expertise, mental models, *known biases*, triggers and example positions, with a separate knowledge file. The moderator is told to name an advisor's bias when it may be colouring the argument.

**Limitations.** One context writes every advisor in sequence, so later advisors see earlier ones; there is no independence. No scoring, no tests. Benchmarks and quotes attributed to named people in `advisors/knowledge/` mostly lack sources. `examples/README.md` describes sample outputs that are not in the repository.

**What we learn.** Put fact-checking *between* rounds, so corrections can change positions. Role-based advisors avoid the likeness and quotation problems of real-person personas.

---

## Recommendations for Hustings

| Recommendation | Motivated by |
|---|---|
| Append-only event log as the single source for CLI, skill, web and replay | Roast Room's shared event shape; `llm-council` losing interrupted runs |
| Seeded shuffle per reviewer, own answer excluded, mapping persisted | No upstream does all three in code |
| Failed or invalid output is a distinct state, never a default vote | Roast Room, Boardroom |
| Verdict label and overrides computed in code; the model explains and cannot change them | Roast Room |
| Hustings and coverage measured against the full panel | `ai-council-public` |
| Debate only on named cruxes or contested claims | Roast Room, kounsel |
| Fact-check between rounds; claims reference evidence records | `board-of-advisors` |
| Concessions must name the argument that caused them | claude-council |
| Tripwires with a date, signal and action feed outcome reviews | claude-council; `aicouncil`'s unfinished predictions |
| Fictional role-based advisors rather than real people | Provenance risk in Roast Room and claude-council |
| Bind to loopback by default | Boardroom, kounsel |
