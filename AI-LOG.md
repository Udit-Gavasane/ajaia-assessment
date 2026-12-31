# How AI was used

One entry per finished step, newest at the bottom. "Claude" is Claude Code with Claude Opus 5.6, "Udit" is me.

## 1. Plan (12:22 to 12:35 PM)

- **Asked:** I pasted the whole task and got a plan: must-haves, what to leave out, time per step, main risk.
- **Changed or rejected:** The first plan was too long. I wrote "stop, keep your responses, short, simple and clear, what is the plan?" and got it in five lines. I approved the scope: write, upload, share, put online. Left out: live typing together, comments, version history.
- **Decision:** Hosted Postgres (Neon) instead of the SQLite file of my starter, because Render's free plan loses local files when it sleeps.

## 2. Server, page and tests (12:35 to 12:50 PM)

- **Asked:** Build it in small steps and test each one.
- **Built by Claude:** the server with access rules, sharing and file import, the page with the editor, a separate autosave module, 12 automated tests.
- **Wrong, and how it was found:**
  - *Opening a document changed it.* The editor library adds an empty line at the end by itself, so just reading a document saved it and could cause false conflicts. The status "Not saved yet" on a screenshot gave it away. The tests had not caught it. Fixed by switching that feature off.
  - *A new title could be lost.* It was saved only when leaving the field. Found by renaming and reloading in the browser. Now the title saves itself.
  - *Typed text could break a save.* The first version of the code that removes invalid characters would have damaged text containing the letters `\u0000`. Found while reading the code again, now covered by a test.
  - *The page could not reach the server* when `PORT` was set on the computer. Claude first blamed a slow database start, then the server's log showed the real reason. The development server now has a fixed port.
