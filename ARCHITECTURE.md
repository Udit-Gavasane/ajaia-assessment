# Architecture note

## What I put first

1. **Nobody loses text.** An editor that loses a paragraph once is not used again. Most of the care went into saving.
2. **Access rules that hold on the server**, not only hidden buttons.
3. **Easy to review:** one click to sign in, two commands to run, nothing to pay or install.

## How it fits together

```
Browser: React + TipTap editor
   |  JSON over /api, session cookie
Server: Node.js 24 + Express        (also delivers the page)
   |  SQL
Database: Postgres on Supabase online, PGlite on a laptop and in tests
```

Four tables: `users`, `sessions`, `documents`, `shares`.

## Main decisions

| I chose | Instead of | Because |
|---|---|---|
| TipTap, a ready-made editor library | building an editor on the browser's own tools | Selection, undo, lists and pasting are hard to get right. The time was better spent on saving and sharing. |
| Saving the text as structured JSON | saving HTML | The server can check it against the list of allowed parts. Scripts cannot get in, because the format has no place for them. |
| One shared list of allowed parts (`shared/schema.js`) | separate rules in page and server | Page, import and save check can never disagree. |
| A version number with every save | "the last save wins" | If someone else saved first, the server refuses with "409 Conflict" and the user decides. The check is inside the SQL update, so two saves at the same moment cannot both win. |
| Asking for changes every 5 seconds | live typing together (WebSockets and Yjs) | It covers "I see what my colleague changed" in a few lines. True live typing would have eaten the time for everything else. |
| Asking "Replace or keep both?" when a file is uploaded again | merging the two texts | Merging needs a view of all differences to be safe. The question is honest and quick. "Replace" keeps the same document, so shared people keep their access. |
| Showing who made the last change | marking every line with its author | It answers "who was that?" at a glance. Authors per line need the history of every edit. |
| Hosted Postgres | an SQLite file | Render's free plan deletes local files when it sleeps. |
| An uptime check through the server (`/api/health/db`) | giving the monitor access to the database | The monitor only learns "ok" or "not ok". It never holds a key and never sees data. |
| PGlite on a laptop (Postgres inside Node.js) | asking reviewers to install Postgres | Same SQL everywhere, no setup, and the tests run against real Postgres behaviour. |
| Three demo people with one click, plus own accounts | only one of the two | Reviewers can test sharing in seconds, and can also use it as themselves. The session is a random token in a cookie that scripts cannot read. |
| Passwords stored as a slow, salted hash (scrypt, built into Node.js) | a login service | No extra account or package. After 10 wrong passwords an email is locked for 15 minutes. |

## Access rules

Every document address goes through one function, `openDocument`, which knows the needed role.

| | Read, download | Edit, rename | Share, delete |
|---|---|---|---|
| Owner | yes | yes | yes |
| Can edit | yes | yes | no |
| View only | yes | no | no |
| Everyone else | "not found" | "not found" | "not found" |

Strangers get "not found" instead of "forbidden", so they cannot learn that a document exists.

## Limits I know about

- The demo people are open to everybody with the link. Nothing private belongs in their documents.
- Emails are not confirmed, and there is no "forgot password". Everybody with an account is one team and sees the names and emails of the others, as in an internal tool. The sign-in page shows only the demo people. A real product would need separate teams and invitations.
- Two people typing in the same document at the same second will meet the conflict message.
- The connection to Supabase is encrypted, but its certificate is not verified. Adding Supabase's certificate file would close that gap.
- An open page loads the document's row every five seconds. Fine for a team, not for thousands of people.
- Tables are created at the start with "create if missing". A growing product needs real migrations.

## With another 2 to 4 hours

1. Live typing together with Yjs. TipTap supports it, so the editor could stay.
2. Version history, because every save already has a number. It would also bring "who wrote this line" and a comparison before replacing a file.
3. Email confirmation, "forgot password", and invitations for people without an account.
4. Browser tests that run by themselves. The page was checked by hand and with scripts in a real browser.
