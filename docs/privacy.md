# Privacy

Hustings has no accounts, no cloud service and no telemetry. Your sessions stay in a database on your computer. The model you use does receive your decision.

## What is stored, and where

Everything is in the data folder: `~/.hustings`, or the folder in `HUSTINGS_HOME`.

| Stored | Contents |
| --- | --- |
| Sessions | Your question, answers, evidence, every advisor's response, the verdict, and token counts where known |
| Sources | Text of the pages and documents read for a session |
| Workspaces | Notes, and the text of the documents you added |
| Journal | Your decisions, forecasts and reviews |
| Library | Advisors and councils you created or edited |
| Settings | Models, prices, allowed hosts. **Not API keys** |

Keys stay in your environment or `.env` file. Hustings does not write them to the database.

On macOS and Linux, only your user account can read the folder and database. They are not encrypted, so use disk encryption if the computer could be lost or shared.

## What leaves your computer

| You are using | Sent to a model | Other requests |
| --- | --- | --- |
| Examples, history, journal, scenarios, export | nothing | none |
| Claude Code | The decision, notes, evidence and earlier answers go to the model Claude Code uses, under your agreement with Anthropic or your cloud provider | Hustings opens the pages that findings cite, to check quotes. Claude Code runs its own web searches |
| API provider | The same content goes to the provider for each task | Search queries go to the provider used for research. Hustings opens the result pages |
| Ollama on your computer | Stays on your computer | Pages from links you supply |

- A web search query contains your decision in one sentence. Quick sessions do not search.
- A website that Hustings opens sees your IP address, as it would from a browser. The request contains nothing about you or your decision, except what is in the address itself.
- Testing a provider in Settings contacts that provider.
- If a provider fails, Hustings does not send the data to another one.

## Who can open the app

The server listens on `127.0.0.1` only and refuses requests from other sites. It has no login. Any program or person using your computer while it runs could reach it. Do not put it behind a public proxy.

## Delete data

| To remove | Do this |
| --- | --- |
| A session, note, document or advisor | Delete it in the app |
| Everything for one project | Delete its workspace |
| Everything | Stop Hustings, then delete the data folder |

Deleting a session also deletes its sources and outcome. It does not delete lessons already saved as notes, or sessions you branched from it.

Deletion removes the rows from the database. Traces may remain in free space, backups and disk snapshots. Copies already sent to a provider follow that provider's rules.

## Redaction

Exports can hide sensitive text:

```sh
pnpm cli export latest --redact --money --terms 'Acme,Project Falcon'
```

| Option | Hides |
| --- | --- |
| `--redact` | Common formats of API keys, tokens, private keys, email addresses and 10-digit phone numbers |
| `--money` | Amounts written with $, €, £ or ₹ |
| `--terms` | The exact words you list |

**Redaction is best effort.** It matches patterns. It will miss names you did not list, amounts without a currency sign, unusual phone formats and anything a reader could work out from context. Read the file before you share it.

The JSON export contains the full event log. Without redaction, it includes everything in the session.
