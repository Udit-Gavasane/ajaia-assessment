# How I used AI

**Tool:** Claude Code with Claude Opus 5.6, in one chat for the whole test. `AI-LOG.md` has the step-by-step record.

## How we worked

I decided the scope, the hosting and what stays out. Claude planned, wrote the code and the tests, and checked the result in a browser. Before the test I had prepared a small empty React and Node.js template, so no time went into setup.

## Where AI saved the most time

- **A first working version in about 20 minutes:** server, access rules, file import, editor and tests.
- **Tests for the hard cases,** such as two people saving at the same moment, or a connection lost during a save.
- **Finding the cause of the failed deploy** from Render's log.

## What I changed or rejected

- The first plan was too long. I asked for it "short, simple and clear" and approved the smaller version.
- Claude proposed Neon as the database host. I chose Supabase with UptimeRobot instead.
- I asked for a database check that keeps the database awake without giving away data. The result is an address that answers only "ok" or "not ok".

- I tested the live app myself and sent back a list of issues. The result: a question when the same file is uploaded twice, the file type next to every name, our own list of people instead of the browser's default one, and "Uploaded" instead of "Changed" for a fresh file.
- I asked whether every line should show who added it, "or too much for this assessment". We settled on showing who made the last change.
- I asked for own accounts next to the demo people. Claude added that the list of people, open to everyone, must then show only the demo people and no real emails.

## Where the AI was wrong

| Mistake | How it was found |
|---|---|
| Just opening a document changed and saved it, because the editor library adds an empty line | The status "Not saved yet" on a screenshot. All tests were green at that moment. |
| A new title was lost when the page was reloaded quickly | Renaming and reloading in the browser |
| The code that removes invalid characters could have damaged normal text | Reading the code again. A test covers it now. |
| It blamed a slow database when the page could not reach the server | The server's log showed a wrong port |

The lesson: green tests were not enough. The two worst mistakes, and all the issues from my own test, showed up only when using the app.

## How the result was checked

- **17 automated tests:** real requests to the server against a real Postgres engine, and the saving logic on its own.
- **In the browser:** writing, formatting, renaming, reloading, sharing, upload, a refused file, view only, the conflict message and the phone size.
- **On the live app:** a script with three users went through upload, sharing, access rules, conflict and download.
- **Not checked:** other browsers than Chrome-based ones, screen readers, Word files with unusual content, and many users at the same time.
