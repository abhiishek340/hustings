# Source provenance

**Status: no upstream code, prompt text, persona, quote or media has been copied into Hustings.** These repositories were read for ideas. If that changes, the change must update this file, name the exact upstream files, and add the required notices.

Licences were read from the files at the commits below, not from GitHub metadata. This is an engineering record, not legal advice.

| Repository | Commit | Licence file | Copyright line (verbatim) | Reuse status |
|---|---|---|---|---|
| [nateherkai/roast-room](https://github.com/nateherkai/roast-room) | `e40f40652d5690c4d9f928c4794c673a99f2cd0e` | MIT + rider | `Copyright (c) 2026 AI Automation Society` | Code reusable with notice. Quotes, likenesses and branding are not |
| [SuperShary/claude-council](https://github.com/SuperShary/claude-council) | `7ac4a5f5e2623ad64aa1d6e80258836afa930b55` | MIT | `Copyright (c) 2026 Shagun Choudhary` | Reusable with notice, excluding quoted lines |
| [SebAustin/Boardroom](https://github.com/SebAustin/Boardroom) | `83dd81d6303ef9caa6a3fe7c740f58056d98abc3` | MIT | `Copyright (c) 2026 Seb Austin` | Reusable with notice |
| [unhingged/council](https://github.com/unhingged/council) | `6b6605c1e2ed61327a480ed572f4d6933748fee8` | MIT | `Copyright (c) 2026 unhingged` | Reusable with notice. README says the roles come from a "publicly circulated prompt concept" |
| [karpathy/llm-council](https://github.com/karpathy/llm-council) | `92e1fccb1bdcf1bab7221aa9ed90f9dc72529131` | **None** | none | **Not reusable.** Ideas only |
| [hagelien/kounsel](https://github.com/hagelien/kounsel) | `64541716352edac7afede90e7a5b36e3c44dee76` | MIT | `Copyright (c) 2025 Jacob Ben David` | Avoid code shared with karpathy (below) |
| [AlexLisong/ai-council-public](https://github.com/AlexLisong/ai-council-public) | `985cc88e6a64bf1d2c250ca43ca7bd878c5323b3` | MIT + `NOTICE.md` | `Copyright (c) 2026 AI Council contributors` | Reusable with notice |
| [alexclowe/aicouncil](https://github.com/alexclowe/aicouncil) | `96819bdf5ae1b89c60e3337a100b040c9754b549` | MIT text | `Copyright (c) 2025 Andrej Karpathy (original llm-council concept and implementation)`<br>`Copyright (c) 2026 Alex Lowe (extended features and modifications)` | Avoid. Authority to license the forked parts not verified |
| [Aldo10012/llm-council](https://github.com/Aldo10012/llm-council) | `a82f5e9e5dfbcfbb3ab1b889cfa188e2b430515c` | MIT | `Copyright (c) 2026 Alberto Dominguez` | `SKILL.md` prose: avoid. Workflow script: persona briefs also echo the unlicensed text |
| [aiwithremy/claude-skills-llm-council](https://github.com/aiwithremy/claude-skills-llm-council) | `55ee36e89e0f3f780099ac50332fbb3ec8d14738` | **None** | none | **Not reusable.** Ideas only |
| [vmuttineni-1/board-of-advisors](https://github.com/vmuttineni-1/board-of-advisors) | `858b1155d73885b130adb03ef86131a05cfe3941` | MIT text | `Copyright (c) 2026` (no holder named) | Avoid copying: holder unclear |

## Material a code licence may not cover

| Repository | Material | Concern |
|---|---|---|
| roast-room | `app/public/portraits/*.webp`, `.claude/skills/newroaster/assets/style-reference.jpg` | Caricatures of 12 real people. `newroaster/SKILL.md` says they were generated from real photographs. Rights in the photographs and publicity rights are not addressed |
| roast-room | `.claude/skills/roast-room/brains/**` | Verbatim quotes from letters, talks, podcasts and interviews. The licence file itself excludes them |
| roast-room | `app/public/brand/ais-*`, `favicon-ais.png` | Organisation logos. MIT gives no express trademark licence |
| roast-room | `app/public/vendor/jspdf.umd.min.js`; Montserrat fonts | Third-party: MIT-style and SIL OFL 1.1; notices are alongside |
| claude-council | "Signature line" fields in `references/councils/*.md` | Verbatim quotes from real people. Accuracy not verified by us |
| claude-council | Persona cards of living people | Names and identities; publicity and endorsement risk |
| Boardroom | `data/downloads/example_ed_donner_acquisition.pdf`, `scripts/example_debate.py` | Mock acquisition report naming a real person |
| unhingged/council | `.github/clawd.png`, `.github/clawd-purple.png` | Mascot art called "Clawd" in `make_og.py`; origin and rights not stated |
| llm-council, aicouncil | `header.jpg` (identical file in both) | Unlicensed at its source |
| kounsel | `frontend/src/assets/icons/*.svg` | Third-party company logos |
| ai-council-public | DM Sans, Instrument Serif; Vite scaffolding | SIL OFL 1.1; MIT. Documented in `NOTICE.md` |
| board-of-advisors | `advisors/knowledge/*.md` | Quotes and benchmarks attributed to named people, mostly without sources |

## Lineage

The MIT files on several repositories sit on top of unlicensed text. We compared normalised eight-word sequences. This measures shared wording, not legal derivation. Measured the other way, about half of karpathy's `council.py` sequences appear in aicouncil's and about 28% in kounsel's.

| File | Compared with | Share of the file's sequences found there |
|---|---|---|
| `Aldo10012 SKILL.md` | `aiwithremy SKILL.md` | 26% |
| `Aldo10012 council-workflow.js` | `aiwithremy SKILL.md` | 2% |
| `unhingged prompts/expansionist.md` | `aiwithremy SKILL.md` | 7% (other prompts 0-2%) |
| `alexclowe backend/council.py` | `karpathy backend/council.py` | 20% |
| `kounsel backend/council.py` | `karpathy backend/council.py` | 13% |
| `kounsel backend/prompts.py` | `karpathy backend/council.py` | 22% |
| `AlexLisong backend/debate.py`, `main.py` | `karpathy backend/council.py` | 0% |

`hagelien/kounsel` presents itself as `jacob-bd/the-ai-counsel` throughout; the relationship between the two accounts was not verified. Kounsel's README acknowledges karpathy for "the original inspiration and codebase", but its licence names only Jacob Ben David.

## Rules for contributors

1. Do not copy from `karpathy/llm-council` or `aiwithremy/claude-skills-llm-council`, including ranking prompts and the five persona descriptions.
2. Do not copy text that overlaps with them from a repository that carries an MIT file.
3. Do not import real-person personas, portraits or quotes from any upstream.
4. If MIT code is reused, keep the full copyright and permission notice, record file and commit here, and add it to the project's third-party notices.
5. Credit ideas in documentation even where no licence requires it.
