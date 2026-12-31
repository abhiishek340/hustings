# Limitations

Read this before you rely on a verdict.

## The advice

- **Nobody has measured its quality.** There is no evidence that Hustings leads to better decisions, that any advisor gives good advice, or that a council beats one careful prompt. The [evaluation suite](evaluation.md) tests the machinery, not the judgement.
- **Agreement between advisors is weak evidence.** All advisors run on the same model unless you [assign different ones](providers.md#choose-models). They share its knowledge, habits and mistakes. Five votes are not five independent opinions.
- **Lenses are not the people.** A lens applies some published ideas through a model. The person might disagree with everything it says.
- **Scores are opinions.** The arithmetic is exact, but the inputs come from a model. Asking twice can give different scores.
- **It is not professional advice.** Do not use it in place of a lawyer, doctor, accountant or financial adviser, or for emergencies.

## Evidence

- **A matched quote proves only that the words are on the page.** It does not prove that they are true or used fairly.
- **Advisor sources were checked lightly.** `url-checked` means the page loaded and matched by title. It does not mean the whole work was read. Harvard Business Review articles, for example, are behind a paywall. 37 of 161 sources are cited without having been opened.
- **Many pages cannot be read**, including those that need a login or JavaScript, and scanned PDFs.
- **Prompt injection is reduced, not solved.** A page can still mislead a model. See [research](research.md#text-that-tries-to-give-orders).
- **Quick sessions do no research** unless you attach a document. They also skip the step that removes options breaking a hard constraint.

## The process

- Peer review standings are shown to you and to the chairman. They do not weight votes or scores.
- Advisors may still guess what a user wants from the wording of the question. Hustings hides your stated preference but cannot neutralise your phrasing.
- Memory search matches words, not meaning.
- The scenario model covers simple subscription businesses only.
- The forecast in the journal is yours. Hustings does not predict outcomes.

## What has not been tested

| Area | State |
| --- | --- |
| Claude Code, quick and standard sessions | Each run live once, on one machine. See [implementation status](../IMPLEMENTATION_STATUS.md) |
| Claude Code, deep sessions, follow-ups and challenges | Not run live |
| Every API provider, including Ollama | Implemented and tested against simulated responses. Not run live |
| Windows | Untested |
| Linux | Configured in CI, which has not run yet. Everything so far ran on macOS |
| Accessibility | Automated checks only. Not tested by people who use assistive technology |

## Practical limits

- **Token and cost figures are unavailable in Claude Code sessions**, because Claude Code does not report them to tools. In API mode, cost is an estimate and leaves out provider web search.
- **PDF export needs a Chromium browser**, such as Chrome or Edge.
- **It is for one person on one computer.** There is no login, sharing or sync. The database is not encrypted.
- **There is no telemetry.** The maintainer cannot see crashes or problems unless you [report them](https://github.com/abhiishek340/hustings/issues).
- Notes, documents and outcomes can be added only in the web app or through the API, not in the terminal.
- Redaction in exports is [best effort](privacy.md#redaction).
- The interface and advisors are in English only.
