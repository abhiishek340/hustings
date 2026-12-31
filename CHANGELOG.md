# Changelog

This file follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## 0.1.0 (unreleased)

The first version.

### Added

- Decision workflow with intake, research, independent analysis, blind peer review, debate, red team, evidence check and verdict, in quick, standard and deep depths
- Append-only event log in local SQLite, with pause, resume, replay and branching
- Scoring in code, with sensitivity checks and limits on confidence
- Quote checking against sources
- 62 advisors, 30 of them lenses based on published work, and 20 councils. Both can be extended
- Claude Code integration: the `/hustings` skill, two agents and an MCP server with two tools
- API mode for Anthropic, OpenAI, Gemini, OpenRouter, Ollama and OpenAI-compatible servers
- Web app, command line and local HTTP API
- Subscription scenario model with sensitivity and break-even
- Workspace notes, documents, and an outcome journal with forecast accuracy
- Export to Markdown, HTML, JSON and PDF, with optional redaction
- Five recorded examples about fictional companies
- 32 deterministic evaluation scenarios, and a runner for live comparisons

### Known gaps

- No API provider has been verified against its live service.
- In Claude Code, one quick and one standard session have been run live. Deep sessions have not.
- Windows is untested.
- No live evaluation results exist.

See [limitations](docs/limitations.md) for the full list.
