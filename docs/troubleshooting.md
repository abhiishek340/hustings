# Troubleshooting

Start with the built-in check. It looks at Node, storage, the library, providers, PDF export and Claude Code:

```sh
pnpm run doctor
```

Add `HUSTINGS_DEBUG=1` before a command to see the full error.

## Starting

**A syntax error, or `node:sqlite` is missing.** Your Node version is too old. Run `node --version`. You need 24 or newer.

**The port is in use.** Another program, or another copy of Hustings, is using 4317. Choose a different port:

```sh
HUSTINGS_PORT=4400 pnpm start
```

Links printed by other commands use `HUSTINGS_PORT`. They do not know about a port given to `serve --port`.

**The page says the web app is not built.** Run `pnpm build`, then start again.

**The page says "This server only answers on localhost".** Open it as `http://localhost:4317`. Other host names are refused on purpose.

**My sessions are gone.** You are probably using a different data folder. `pnpm run doctor` prints the folder in use. Set it with `HUSTINGS_HOME`, in your shell or in the repository's `.env`.

## Claude Code

**`/hustings` is not offered.** Start `claude` in the repository folder, or [install the skill](claude-code.md#use-it-in-other-projects) in your project. Restart Claude Code after installing.

**The `hustings` tools are missing.** Run `/mcp` in Claude Code, and approve or reconnect the `hustings` server. If it fails to start, run `pnpm install` in the Hustings folder.

**The web app shows a session that never moves.** Sessions created for Claude Code run only while Claude Code is working on them. Run `/hustings resume <id>` there.

**It stopped halfway.** Use the same command. Finished work is kept, and unfinished tasks are given out again.

**Token usage shows as unknown.** Claude Code does not report it to tools. See [usage limits](claude-code.md#usage-limits).

## API mode

**API mode is unavailable.** You need both a key and a default model in Settings. Restart Hustings after you edit `.env`.

**The key is refused, although I changed it.** A variable in your shell wins over `.env`. Check it with `echo $ANTHROPIC_API_KEY`, using your provider's variable.

**Ollama cannot be reached.** Start it with `ollama serve`, or set `OLLAMA_HOST`.

**An advisor failed.** Open the transcript, read the reason and try again. Small local models often fail to produce the required structure. Try a larger one.

**No cost is shown.** Enter a price for the model in Settings, under the name shown on the Usage page.

## During a session

**The session stopped because too few advisors answered.** At least half must answer, and never fewer than two. Fix the cause, then resume.

**A stage was skipped.** The request, token, cost or time limit was close. The session lists what was skipped. Start a new one with a higher limit if it matters.

**Confidence is lower than expected.** The verdict lists the limits that apply. See [recommendation confidence](scoring.md#recommendation-confidence).

**My document was not used.** Quick sessions do no research and do not read documents. Use standard or deep.

**A citation says "mismatch".** The page was read but the quoted passage was not on it. The model may have paraphrased, or the page may have changed. Open the source yourself.

**A citation says "unavailable".** The page needs a login or JavaScript, blocked the request or timed out.

## Export

**PDF export fails.** It needs Chrome, Edge or Chromium. Install one, or set `HUSTINGS_BROWSER` to its full path. Otherwise export HTML and print it from your browser.

## Report a bug

[Open an issue](https://github.com/abhiishek340/hustings/issues) with the output of `pnpm run doctor`, what you did and what happened. Remove private details first. Report security problems [privately](../SECURITY.md).
