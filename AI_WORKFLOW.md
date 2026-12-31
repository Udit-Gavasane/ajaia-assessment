# How I used AI

`AI-LOG.md` has the full record, step by step, with my own prompts.

## 1. Which AI tools

**Claude Code with Claude Opus 5.6**, in one chat for the whole test. Before the test I had prepared a small empty React and Node.js template.

**Who did what:** I decided scope, hosting and product behaviour, set up the accounts, and tested the app as a user. Claude proposed the plan and the technical design, wrote the code and the tests, and ran the checks.

## 2. Where AI sped up my work

- **A first working version in about 20 minutes:** server, access rules, file import, editor and tests.
- **Tests for hard cases,** such as two people saving at the same moment, or a connection lost during a save.
- **Finding the cause of the failed deploy** from Render's log.
- **Short rounds:** most of my change requests were live within a few minutes, with tests.

## 3. How I directed it, and what I changed or rejected

| My decision | What came out of it |
|---|---|
| **Smaller plan.** The first one was too long. | A plan in five points: write, upload, share, put online, hand in |
| **Supabase with UptimeRobot** instead of the proposed Neon | The database and the server stay awake for reviewers |
| **A database check that leaks nothing** | An address that answers only "ok" or "not ok", also when the database fails |
| **A backup.** When Supabase got stuck, I was ready to switch to Neon. | Supabase came up just before I started with Neon, so the switch was not needed. |
| **Test with a phone,** not only a second window | Sharing tried on two real devices |
| **Ask when a file is uploaded twice** | Replace, keep both or cancel |
| **No default browser menus,** "Uploaded" instead of "Changed" for a new file | A more consistent app, and a list that tells the truth |
| **Own accounts** next to the demo people, and **teammates must see each other** | Reviewers can use the app as themselves. Claude had hidden new accounts from all lists. I found that when testing and called it a flaw. |
| **Font size, and a choice of Word, Markdown or text for the download** | The same three file types in and out |
| **Rejected: the "TeamDocs" tag.** I had to ask what it means. | Tags only for uploaded files |
| **Kept small:** I asked if showing who added each line was "too much for this assessment" | Only the last change shows a name |

## 4. Where the AI was wrong

| Mistake | How it was found |
|---|---|
| Just opening a document changed and saved it, because the editor library adds an empty line | The status "Not saved yet" on a screenshot. All tests were green at that moment. |
| A new title was lost when the page was reloaded quickly | Renaming and reloading in the browser |
| The code that removes invalid characters could have damaged normal text | Reading the code again. A test covers it now. |
| It blamed a slow database when the page could not reach the server | The server's log showed a wrong port |

The lesson: green tests were not enough. Somebody has to use the product.

## 5. How the result was verified

- **Correctness:** 19 automated tests. They send real requests to the server with a real Postgres engine: rights of stranger, viewer, editor and owner, two saves at once, file import and export, dangerous files, passwords.
- **UX quality:** I tested in two rounds as two users, on a computer and a phone. The first round gave a list of issues with screenshots, the test of the new accounts showed that teammates could not see each other. All of it was fixed or cut on purpose. The last round, also with a real Word file and a download opened in Word, was fine. Claude checked the changes in a browser, also at phone size.
- **Reliability:** tests for automatic saving during a lost connection and during a running save. A script with three users on the live app. A fresh copy of the project was installed and tested by following the README.
- **Not checked:** browsers that are not based on Chrome, screen readers, unusual Word files, and many users at the same time.
