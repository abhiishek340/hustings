# Providers

API mode lets Hustings call a model provider with your own key. You do not need it if you use [Claude Code](claude-code.md).

**Status: every provider below is implemented, not live-verified.** The adapters are tested against simulated responses. No request has been made to a real account, so expect to find rough edges, and please report them.

## Supported providers

| Provider | Variables | Web search | Reports cost | Status |
| --- | --- | --- | --- | --- |
| Anthropic | `ANTHROPIC_API_KEY` | yes | no | implemented, not live-verified |
| OpenAI | `OPENAI_API_KEY` | yes | no | implemented, not live-verified |
| Google Gemini | `GEMINI_API_KEY` | yes | no | implemented, not live-verified |
| OpenRouter | `OPENROUTER_API_KEY` | no | yes | implemented, not live-verified |
| Ollama | `OLLAMA_HOST`, optional | no | no | implemented, not live-verified |
| OpenAI-compatible server | `OPENAI_COMPATIBLE_BASE_URL`, and `OPENAI_COMPATIBLE_API_KEY` if it needs one | no | no | implemented, not live-verified |

`OLLAMA_HOST` accepts a URL, `host:port` or a host name. Without it, Hustings tries Ollama's usual local address.

## Set one up

1. Copy [`.env.example`](../.env.example) to `.env` in the repository, or put a `.env` in your data folder.
2. Set the variable for one provider.
3. Restart Hustings.
4. Open Settings in the app. Press **Test** next to the provider, then choose a default provider and model.

**Test** only lists the models your key can use. It does not run a completion, so a pass does not prove that sessions will work.

Keys are read from the environment or `.env`. They are never written to the database, sent to the browser or included in exports.

## Choose models

A task uses the first match:

1. the model set for that advisor
2. the model set for that kind of task, such as research or the verdict
3. the default model

Giving advisors different models is the best way to reduce shared blind spots. It also sends your decision to each provider involved.

If a provider fails, Hustings retries where that makes sense and then stops the task. It never switches to another provider or model.

| Failure | Retried |
| --- | --- |
| Rate limit, timeout, service unavailable, unreadable answer | yes, up to the attempt limit |
| Bad key, wrong configuration, refusal, answer cut off by the token limit | no |

## Structured output

Every answer must be JSON that matches a schema. Hustings uses the provider's own structured output feature. If the provider rejects the schema, it asks the same model again with the schema in the prompt.

Hustings does not repair broken JSON or guess missing fields. The [acceptance gate](architecture.md#the-acceptance-gate) checks every answer, whatever the provider promised.

## What is sent where

| Sent | To |
| --- | --- |
| The decision, your answers, selected notes, evidence, relevant advisor profiles and earlier answers | The provider chosen for that task |
| The restated decision, plus one missing fact (three in deep sessions), as search queries | The provider used for research, if it offers web search |
| Requests for pages | The websites that research reads |

Requests to OpenAI ask it not to store the response (`store: false`). Each provider's own terms decide what it keeps. With Ollama on your own machine, model requests stay there.

Hustings does not follow redirects from a provider, so a key is not passed to another host.

## Cost

API requests are billed by the provider. Before a session, Hustings shows how many requests to expect. It can also show a cost range once you have entered a price for the model and it has at least five past requests to measure from. The figure is an estimate.

Set `maxRequests`, `maxTokens`, `maxCostUsd` or `maxMinutes` to limit a session. The cost limit needs a price, or a provider that reports cost.

Known gaps:

- Tokens used by provider web search are not included in usage figures.
- Prices match the model name in the response. A price for `model-x` also covers dated versions such as `model-x-20260101`, but not other models such as `model-x-mini`.
