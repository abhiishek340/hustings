# Naming

Checked 2026-12-31. **Recommendation: Hustings. Runner-up: Weighhouse. Do not ship as Quorum.**

Method: HTTP status from the npm registry and PyPI, GitHub repository search (`in:name`), RDAP for domains, and web search. These are point-in-time checks. A registry 404 means no package is published under that name; npm can still refuse a name at publish time. No trademark register was searched.

## Why not Quorum

The name is taken in this exact category, not just in software generally.

| Conflict | What it is |
|---|---|
| [Solvely-Colin/Quorum](https://github.com/Solvely-Colin/Quorum), npm [`quorum-ai`](https://www.npmjs.com/package/quorum-ai) | Multi-AI deliberation framework. Already installs a `quorum` binary |
| [Detrol/quorum-cli](https://github.com/Detrol/quorum-cli) (136 stars) | Multi-agent discussion CLI for structured LLM debates. Also reserves npm `quorum-cli` |
| PyPI [`quorum-council`](https://pypi.org/project/quorum-council/) | "A council of AI agents that deliberate your hardest decisions" |
| [Quorum](https://www.quorum.us/products/quincy-ai/) (Quorum Analytics) | Public affairs software with an AI assistant, Quincy |
| [Quorum blockchain](https://github.com/Consensys-inc-archive/quorum) (4,755 stars, archive org) | Permissioned Ethereum, created at J.P. Morgan, later Consensys |
| [Quorum language](https://quorumlanguage.com/) | Accessible programming language |
| npm `quorum`, PyPI `quorum` | Both taken (an empty placeholder and a Flask extension library) |

## Alternatives

"Free" means the registry returned 404.

| Name | Sense | npm | PyPI | Notable conflicts | Verdict |
|---|---|---|---|---|---|
| **Hustings** | Platform where candidates speak and are questioned before a vote | free | free | 13 GitHub name matches, top 2 stars; the GitHub user `hustings` exists | **Recommended** |
| **Weighhouse** | Public building where goods were weighed honestly | free | taken | PyPI `weighhouse` 0.0.1 is an "admission jury" UI for multi-agent memory ([cypwin/weighhouse](https://github.com/cypwin/weighhouse), 0 stars) | Runner-up |
| Moothouse | House of debate | free | free | No GitHub matches | Clear, but "moot" also reads as "irrelevant" |
| Folkmoot | Anglo-Saxon assembly | free | free | [Howardzhangdqs/folkmoot](https://github.com/Howardzhangdqs/folkmoot), an agent messaging app; folkmoot.ai registered | Adjacent use |
| Moothall | Assembly hall | free | free | [WDCI-J/moothall](https://github.com/WDCI-J/moothall), a control plane for coding agents | Adjacent use |
| Dissensus | Productive disagreement | free | free | GitHub org `dissensus-ai` does multi-agent AI work | Adjacent use |
| Contrapunt | Independent voices | free | free | Mostly music projects | Hard to spell |
| Heliast | Athenian juror | free | free | Small unrelated repos | Obscure |
| Audira | Coined from "to hear" | free | free | Several music players | Sounds like audio software |
| Quorate | Having a quorum | taken | taken | npm `quorate` is a multi-provider AI code review council | Rejected |
| Dialectic | Reasoning by opposition | taken | taken | npm `dialectic` is a multi-agent debate CLI | Rejected |
| Dissent | Recorded disagreement | taken | taken | npm `dissent` compares answers across AI models | Rejected |
| Althing | Icelandic parliament | taken | taken | "The Althing", multi-agent research councils | Rejected |
| Consilium | Counsel | taken | taken | Latin for "council", a crowded theme | Rejected |

## Why Hustings

- The metaphor matches the product: the options stand, they are questioned, and the user decides. The advisors do not decide.
- It avoids the crowded council, board and boardroom vocabulary.
- `hustings` works as both package and command. `hustings-cli` is also free on npm.
- One web search found no AI or decision product using the name.
- `hustings.dev` and `hustings.ai` returned no RDAP record. `hustings.com` is registered.

Drawbacks: it is a British, political word that some readers will need explained, and it is plural in form. The GitHub organisation name is unavailable, which does not matter for a repository under a personal account.

## Before publishing

1. Re-check the registries.
2. Search the relevant trademark registers.
3. Keep name, tagline, binary and package scope in one configuration module.
