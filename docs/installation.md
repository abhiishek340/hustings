# Installation

## Requirements

| Need | Why |
| --- | --- |
| Node.js 24 or newer | Runs the TypeScript source directly and provides the built-in SQLite database |
| pnpm | Installs dependencies. `package.json` pins the version |
| Claude Code | Only for Claude Code mode |
| Chrome, Edge, Chromium or Brave | Only for PDF export |

The CI workflow is set up for Linux and macOS on Node 24 and 26. Windows is untested.

Hustings is not on npm. Install it from source.

## Install from source

```sh
git clone https://github.com/abhiishek340/hustings.git
cd hustings
pnpm install
pnpm run doctor
```

Use `pnpm run doctor`, with `run`. Plain `pnpm doctor` is a pnpm command of its own.

The doctor checks Node.js, the data folder, the database, the advisor library, providers, the port, the web build, the PDF browser and Claude Code. `ok` and `info` need no action. `warn` limits one feature. `FAIL` needs fixing, and the exit code is then 1.

## Start it

| Command | Effect |
| --- | --- |
| `pnpm start` | Builds the web app if needed, serves it and opens your browser |
| `pnpm demo` | The same, opened on a recorded example |
| `pnpm cli <command>` | Runs the command line tool, for example `pnpm cli history` |

The server listens on `127.0.0.1` only. There is no option to expose it to a network, because it has no login.

## Get a `hustings` command

`pnpm build` writes a self-contained folder, `dist/`, that needs only Node.js:

```sh
pnpm build
node dist/hustings.mjs doctor
```

To call it as `hustings` from anywhere, link that folder:

```sh
npm install --global ./dist
hustings doctor
```

The link points at `dist/`, so keep the folder where it is.

## Settings and data

Set these as real environment variables:

| Variable | Default | Effect |
| --- | --- | --- |
| `HUSTINGS_HOME` | `~/.hustings` | Folder for the database and an optional `.env` |
| `HUSTINGS_PORT` | `4317` | Port for the local server |
| `HUSTINGS_BROWSER` | found automatically | Path of the browser that prints PDFs |

Provider keys can also go in a `.env` file, either in the repository or in the data folder. If a key is in both, the data folder wins. A variable in your shell wins over both. The variables above can go there too. `HUSTINGS_HOME` only makes sense in the repository's file, because it says where the other one is. [`.env.example`](../.env.example) lists everything.

## Update

```sh
git pull
pnpm install
pnpm start
```

The database upgrades itself. An older version refuses to open a database written by a newer one. If you installed the skill in other projects, run `install-skill` again with `--force`.

## Back up, move or remove

Stop the server first. Then copy, move or delete the data folder. It holds every session, note, document and setting.

To uninstall, delete the data folder and the checkout. If you added the skill to Claude Code, see [Remove it](claude-code.md#remove-it).
