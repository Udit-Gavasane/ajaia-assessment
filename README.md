# TeamDocs

A small document editor for teams, inspired by Google Docs: write, import a file, share it with a colleague.

**Live: https://ajaia-teamdocs.onrender.com** (on a free plan: if nobody used it for a while, the first visit can take about a minute)

## Try it

| Person | Email | What they see at the start |
|---|---|---|
| Asha Patel | asha@example.com | Owns "Launch plan", can read "Team handbook" |
| Ben Carter | ben@example.com | Owns "Team handbook", can edit "Launch plan" |
| Chloe Martin | chloe@example.com | Can read "Team handbook" |

The demo people need no password: click one to sign in. Or create your own account with a name, an email (it can be made up) and a password. **To see sharing from both sides, open the second person in a private window** or on another device (all tabs of one browser window share one sign-in).

## Run it on your computer

Needs [Node.js 24](https://nodejs.org). No database to install, no keys.

```
npm install
npm run dev
```

Open http://localhost:5180. Your data is kept in `data/pg`. Delete that folder to start again.

| Command | What it does |
|---|---|
| `npm test` | All automated tests |
| `npm run build`, then `npm start` | Page and server together on http://localhost:3180, like online |

## What it can do

- **Write:** create, rename, edit and delete documents. Bold, italic, underline, strikethrough, three heading sizes, font size, bulleted and numbered lists, quotes, undo and redo. Everything saves itself.
- **Upload:** a **.txt, .md or .docx file up to 2 MB** becomes a new document. Headings, lists, links, bold, italic and underline are kept. Pictures are left out, and tables become plain paragraphs. If you upload a file you already have, the app asks: replace it, keep both, or cancel. Files to try are in `samples/`.
- **Team:** everybody with an account is one team and is listed on the start page and when sharing.
- **Share:** the owner gives a person "Can edit" or "View only", changes it or takes it away. "My documents" and "Shared with me" are separate lists. They show the file type (MD, TXT, DOCX) of uploaded documents and who made the last change.
- **Work together:** changes by others appear within about five seconds. If two people change the same document at once, nothing is overwritten silently: the second person can keep their text as a copy or load the newest version.
- **Download** a document as Word, Markdown or text, the same three types as for the upload. Word keeps the formatting, Markdown has no font sizes, and text keeps only words and lists.

Known limits: no typing together letter by letter, no comments, no version history, no email confirmation and no "forgot password".

## Put it online

`render.yaml` describes the service for [Render](https://render.com) (free plan). It needs one setting, `DATABASE_URL`, the address of a Postgres database, for example a free one from [Supabase](https://supabase.com) (use the "Session pooler" address, because Render cannot reach the direct one). Tables and demo data are created at the first start.

Free plans fall asleep. A monitor such as UptimeRobot that opens `/api/health/db` every 5 minutes keeps both the app and the database awake. That address answers only `{"ok":true}`.

## Where things are

- `src/`: the page (React). `EditorPage.jsx` is the editor, `autosave.js` decides when to save, `api.js` holds every call to the server.
- `server/`: `app.js` has all addresses and the access rules, `import.js` reads files, `export.js` writes them, `content.js` checks what is saved, `db.js` holds the tables.
- `shared/schema.js`: what a document may contain, used by both the page and the server.
- `test/`: automated tests.
- `ARCHITECTURE.md`: how it is built and why. `AI_WORKFLOW.md` and `AI-LOG.md`: how AI was used.
