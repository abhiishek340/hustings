# Contributing

Thank you for helping. Small, focused changes are easiest to review.

By taking part you agree to the [code of conduct](CODE_OF_CONDUCT.md). Your contribution is licensed under the [MIT licence](LICENSE).

## Where to start

- Fix something that confused you in the docs.
- Improve or add an advisor or council.
- Add an [evaluation scenario](docs/evaluation.md#add-a-scenario).
- Run a standard or deep session, or an API provider, and report what happened. [Much of this is untested](docs/limitations.md#what-has-not-been-tested).
- Pick something from the [roadmap](ROADMAP.md).

For a large change, open an issue first so that we can agree on the approach.

## Make a change

```sh
pnpm install
pnpm dev
pnpm check
```

1. Create a branch.
2. Make the change, with a test that fails without it.
3. Update the docs if behaviour changed.
4. Run `pnpm check`. If you changed the web app, also run `pnpm test:e2e`.
5. Open a pull request that says what changed, why, and how you checked it.

[Development](docs/development.md) explains the commands and code rules.

## Add an advisor

Built-in profiles live in [`advisors/profiles`](advisors/profiles), one file per advisor, named after its id. [Custom advisors](docs/custom-advisors.md) explains the fields.

A new advisor should disagree with existing ones about something specific. In the pull request, name a decision where it would say something no other advisor would.

Checklist:

- `kind` is `archetype` for a role, or `inspired` for a lens.
- Each `sourced` principle points to a source that documents it. Everything else is `interpretation`.
- Open every link. Use `url-checked` with today's date only if the page loaded and matched. Otherwise use `cited-not-checked`.
- No quotations, invented credentials or invented statistics.
- For a real person: published professional ideas only, nothing private, no likeness, and a summary that says it is a simulation.
- No heuristic repeats another advisor's. A test checks this.
- Limitations and blind spots are specific.

## Add a council

Councils live in [`councils`](councils). Order matters, because the first three seats are the ones used in quick sessions. One of them must have a skeptic or dissenter as its first candidate. See [councils](docs/councils.md).

## Third-party material

Do not copy code, prompts or text from another project unless its licence allows it. If it does, keep the notice and add an entry to [ATTRIBUTIONS.md](ATTRIBUTIONS.md).

## AI-assisted changes

They are welcome. You are responsible for what you submit: read it, run it and be able to explain it. Coding agents should follow [AGENTS.md](AGENTS.md).

## Reports

Use [issues](https://github.com/abhiishek340/hustings/issues) for bugs and ideas. Remove private details from session exports first. Report security problems as described in [SECURITY.md](SECURITY.md), not in a public issue.
