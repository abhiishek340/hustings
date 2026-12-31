# Decision memory

A workspace keeps notes, documents, sessions and outcomes for one company, project or part of your life. Notes help later sessions start with what you already know.

## What a note is

A note has a title, a body and a kind, such as a constraint, preference, goal or lesson. You write notes on the Workspace page. When you [review an outcome](outcomes.md) and enter a lesson, Hustings saves it as a note too.

Hustings does not write notes on its own. Nothing is extracted from your sessions behind your back.

## How notes reach a session

If you do not choose notes yourself, Hustings picks:

- up to 6 notes that match the words in your question
- up to 4 recent notes that are constraints, preferences or goals

The search is ordinary full-text search. It matches words and their endings, not meaning. A note about "charges" will not match a question about "pricing".

Each note is cut to 800 characters and copied into the session. It then appears in the evidence list, labelled as provided by you, so you can see what was used. Editing or deleting the note later does not change past sessions.

Every advisor sees the notes used. If a note records what you would like to do, it can pull their answers toward it. Keep preferences about the current decision out of notes, or leave those notes out when you start the session.

## Workspaces

Use separate workspaces for things that should not mix. Notes, documents and outcomes stay inside their workspace. Advisors and councils are shared by all of them.

Deleting a workspace removes everything in it. You cannot delete the last one.

## Branch a past decision

If the facts change, branch the session: describe what changed, and Hustings starts a new session linked to the old one. Then compare them:

```sh
pnpm cli compare <first-id> <second-id>
```

You can branch a recorded example as well, which is an easy way to start from a filled-in brief.
