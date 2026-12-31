# Notes for Claude in this project

A starter for a timed test: a job assessment, 240 minutes. The use of AI is allowed and wanted there. Udit decides, you build and check.

## How to work here

- When Udit writes "start", read `START.md` and do what it says. It is the brief for this chat and stays out of Git.
- `TASK.md` holds the rules of the test, the start time and the task, word for word. Read it first, and again whenever the chat was shortened. It stays out of Git.
- Speed counts. Small steps, and the app runs after each one.
- Before the first line of code: a short plan with must-haves, nice-to-haves, what gets left out, and questions about the task.
- Simple solutions first. No new package unless it saves real time.
- Udit has to be able to explain every decision later. Give the reason for each important one in one or two lines.
- Say plainly what was not tested.

## Commands

- `npm run dev`: page on http://localhost:5180, server on http://localhost:3180
- `npm test`: tests of the server
- `npm run build`, then `npm start`: page and server together on http://localhost:3180

## Structure

- `src/`: React page (Vite, plain CSS in `src/styles.css`). Every call to the server goes through `src/api.js`.
- `server/app.js`: Express 5, all addresses under `/api`. Errors go out as `{ "error": "a readable sentence" }`.
- `server/db.js`: Postgres. Online it is Supabase (`DATABASE_URL`), on a laptop and in the tests PGlite, which needs no setup.
- `shared/schema.js`: what a document may contain, used by the page and the server. Change it only there.
- `ARCHITECTURE.md` explains the decisions.

## Putting it online

- Every push to `main` goes live on Render: https://ajaia-teamdocs.onrender.com
- An uptime monitor opens `/api/health/db` every 5 minutes, so Render and Supabase stay awake.
- Keys belong in `.env` and in Render's settings, never in the code.

## Keep the record

- After each finished step, add an entry to `AI-LOG.md`: what was asked, what Udit kept, changed or rejected, and what was wrong and how it was found. Only what really happened.
- `ANSWER.md` is the text for the form. Fill it when Udit asks, from `AI-LOG.md` and the code, in short and simple English. Never claim something that was not done or tested. It stays out of Git.

## Git

- The repository is https://github.com/Udit-Gavasane/ajaia-assessment, on Udit's personal account. It is private. The reviewers can only open it once it is public: Settings > General > Danger Zone > Change visibility. Remind Udit before the answer goes out.
- After each finished step, give Udit the commit command with one short line, so the history shows how the work grew. Udit runs git, unless Udit says in the chat that you should.
