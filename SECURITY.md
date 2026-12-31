# Security

## Report a vulnerability

Please report it privately through GitHub: [open a private report](https://github.com/abhiishek340/hustings/security/advisories/new). GitHub explains [how private reporting works](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability).

Include the version, the steps to reproduce it and what an attacker gains. Do not open a public issue, and leave out real keys and private sessions.

Hustings has one maintainer and no guaranteed response time. There is no bug bounty.

## Supported versions

Fixes go into the latest version on the main branch. There are no older releases to support yet.

## What Hustings protects

Your decisions, notes, documents and API keys, and the computer it runs on.

| Threat | Defence | What remains |
| --- | --- | --- |
| A website you visit calls the local server | Listens on `127.0.0.1` only. Checks the `Host`, `Origin` and `Sec-Fetch-Site` headers. Accepts writes only as JSON | Other programs and users on the same computer can connect. There is no login |
| A crafted link makes Hustings read your private network | Allows only public addresses on ports 80 and 443, connects to the address it checked, and rechecks redirects | Pages opened by Claude Code's own web tools are outside these checks |
| Text in a page or document instructs the model | Marks outside text with random codes. Gives advisors no tools beyond two council calls. Validates every answer | A model can still be misled. The researcher agent also has web access |
| A model invents evidence | Removes citations that do not exist. Matches quotes against the source | A real quote can be false or misused |
| A key leaks | Reads keys from the environment. Never stores them or sends them to the browser. Does not follow provider redirects | Anyone who can read your `.env` file has the key |
| Harmful content runs in the web app or a report | Escapes content and sets a strict content security policy in the app | |
| Someone reads the database file | Restricts file permissions to your account | The database is not encrypted |

[Research](docs/research.md#protection-when-fetching-pages) and [privacy](docs/privacy.md) have the details.

## Out of scope

- An attacker who already controls your user account
- Exposing the server to a network through a proxy or tunnel, which is not supported
- Poor or biased advice, unless it comes from bypassing a safeguard listed above
- How a model provider handles data after receiving it
