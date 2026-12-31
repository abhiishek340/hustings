# HTTP API

The web app uses a local JSON API that you can use too. The contract, with every request and response type, is in [`packages/core/src/api.ts`](../packages/core/src/api.ts).

The API may change before version 1.0.

## Basics

- Start it with `pnpm start`, or `pnpm cli serve --no-open`. The address is `http://localhost:4317`.
- It answers only on this computer. There is no login.
- Send JSON with `Content-Type: application/json`.
- Requests from other websites are refused.
- Creating something returns `201`.
- Errors look like this:

```json
{ "error": { "code": "not-found", "message": "That session was not found" } }
```

| Status | Meaning |
| --- | --- |
| 400 | The request does not match the schema. `details` lists the problems |
| 403 | Wrong host, or a request from another site |
| 404 | No such item |
| 409 | Not possible in the current state, or the id is taken |
| 413 | The file is too large |
| 415 | The body is not JSON |

## Example

```sh
curl -s http://localhost:4317/api/meta

curl -s http://localhost:4317/api/sessions \
  -H 'Content-Type: application/json' \
  -d '{"question":"Should we open a second office?","depth":"quick","executor":"claude-code"}'

curl -s 'http://localhost:4317/api/sessions/example-pricing/events?after=0'
```

A session with `"executor": "api"` starts at once and uses your provider. One with `"claude-code"` waits for Claude Code.

## Endpoints

| Method and path | Purpose |
| --- | --- |
| `GET /api/meta` | Version, data folder, ready providers, PDF support |
| `GET /api/doctor` | Setup checks |
| `GET`, `POST /api/advisors` | List, or create |
| `PUT`, `PATCH`, `DELETE /api/advisors/:id` | Edit, enable or disable, delete or revert |
| `GET /api/advisors/:id/versions` | Earlier versions |
| `GET /api/councils` | List |
| `PUT`, `DELETE /api/councils/:id` | Save or delete a custom council |
| `GET`, `POST /api/workspaces` | List, or create |
| `PATCH`, `DELETE /api/workspaces/:id` | Rename, or delete with everything in it |
| `GET`, `POST /api/workspaces/:id/memory` | List or search with `?q=`, or add a note |
| `PUT`, `DELETE /api/memory/:id` | Edit or delete a note |
| `GET`, `POST /api/workspaces/:id/documents` | List, or add a file or link |
| `DELETE /api/documents/:id` | Delete a document |
| `GET`, `POST /api/sessions` | List with `?workspaceId=` and `?q=`, or create |
| `POST /api/estimate` | Expected requests, and cost if known |
| `GET /api/sessions/:id/events` | The event log, from `?after=` |
| `GET /api/sessions/:id/stream` | Live events |
| `POST /api/sessions/:id/actions` | Act on a session |
| `DELETE /api/sessions/:id` | Delete |
| `GET /api/sessions/:id/export` | Download. `format` is `md`, `html`, `json` or `pdf`. `redact=1`, `money=1` and `terms=a,b` hide text |
| `GET /api/outcomes` | Journal records |
| `PUT /api/sessions/:id/outcome` | Record a decision, once |
| `POST /api/sessions/:id/outcome/reviews` | Add a review |
| `GET /api/usage` | Requests, tokens and cost per session |
| `GET`, `PUT /api/settings` | Read or replace settings |
| `GET /api/providers` | Which providers have a key. Never the key |
| `POST /api/providers/:id/test` | Contact a provider and list its models |

`PUT /api/settings` replaces everything. Read the settings, change what you need and send the whole object back.

## Session actions

Send `{ "type": "...", ... }` to `/api/sessions/:id/actions`.

| Type | Other fields |
| --- | --- |
| `pause`, `resume`, `cancel` | |
| `retry` | `taskId` |
| `confirm-intake` | `intake` |
| `confirm-council` | `advisorIds`, optional `criteria` |
| `intervene` | `text` |
| `add-evidence` | `claim`, optional `sourceTitle`, `url`, `excerpt`, `label` |
| `ask` | `advisorId`, `question` |
| `challenge` | optional `question` |
| `save-scenario`, `remove-scenario` | `scenario`, or `scenarioId` |
| `branch` | `changes`, optional `intake`. Returns the new session's id |

Recorded examples accept only `branch`, `save-scenario` and `remove-scenario`.

## Events and live updates

The server sends events, not a finished state. Rebuild the state with `fold` and `reduce` from `@hustings/core`, as the web app does.

The stream uses server-sent events. Each message has the name `session`, the sequence number as its `id`, and one event as JSON. Browsers reconnect with `Last-Event-ID` and miss nothing. Other clients can pass `?after=N`. A `gone` message means the session was deleted.
