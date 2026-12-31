# How AI was used

One entry per finished step, newest at the bottom. "Claude" is Claude Code with Claude Opus 5.6, "Udit" is me.

## 1. Plan

- **Asked:** I pasted the whole task and got a plan: must-haves, what to leave out, time per step, main risk.
- **Changed or rejected:** The first plan was too long. I wrote "stop, keep your responses, short, simple and clear, what is the plan?" and got it in five lines. I approved the scope: write, upload, share, put online. Left out: live typing together, comments, version history.
- **Decision:** Hosted Postgres instead of the SQLite file of my starter, because Render's free plan loses local files when it sleeps.

## 2. Server, page and tests (pushed at 12:43 PM, 21 minutes after the start)

- **Asked:** Build it in small steps and test each one.
- **Built by Claude:** the server with access rules, sharing and file import, the page with the editor, a separate autosave module, 12 automated tests.
- **Wrong, and how it was found:**
  - *Opening a document changed it.* The editor library adds an empty line at the end by itself, so just reading a document saved it and could cause false conflicts. The status "Not saved yet" on a screenshot gave it away. The tests had not caught it. Fixed by switching that feature off.
  - *A new title could be lost.* It was saved only when leaving the field. Found by renaming and reloading in the browser. Now the title saves itself.
  - *Typed text could break a save.* The first version of the code that removes invalid characters would have damaged text containing the letters `\u0000`. Found while reading the code again, now covered by a test.
  - *The page could not reach the server* when `PORT` was set on the computer. Claude first blamed a slow database start, then the server's log showed the real reason. The development server now has a fixed port.

## 3. Two people, phone view, Markdown download (pushed at 12:46 PM)

- **Checked in a real browser:** a second user changed the open document and the change appeared by itself. Then both changed it at once: the warning came, "Keep mine as a copy" kept my text, and the other version stayed untouched. Upload through the file field, a refused .png, the view-only page and the phone size were checked too.
- **Changed:** title, toolbar and warnings now stay visible while scrolling. Before, the conflict warning could be out of sight in a long document.
- **Added:** download as Markdown, the one nice-to-have from the plan. A test uploads a file, downloads it again and compares both.
- **Known and left as it is:** text that only looks like Markdown, such as a line starting with "#", is not marked as plain text in the download.

## 4. Database host and uptime check

- **Asked:** "I'm planning to use supabase with uptime robot, but with uptime, it needs to query the database to keep it alive on supabase, so what query can we make which also would leak the sensitive info of the database" (I meant "would not leak")
- **Changed by me:** Claude proposed Neon as the database host. I chose Supabase together with UptimeRobot, and asked for a query that keeps the database awake without giving away data.
- **Built by Claude:** `/api/health/db` runs one tiny read on the server and answers only "ok" or "not ok", also when the database reports an error. A test checks that no error text gets out. The tables are also closed for Supabase's own web address, and the connection is always encrypted.

## 5. Online on Render and Supabase (live at 1:19 PM)

- **My decision:** the new Supabase project was stuck while Supabase had a technical problem. I wrote "let's get started with neon set up in the meantime". Supabase came up just before I started, so Neon stayed the backup.
- **What went wrong:** the first deploy failed. I sent the log to Claude. The code was fine, but the database address was not: the server took the user name for the server name. I set a new database password with only letters and numbers and entered the address again. Then it worked.
- **Changed because of that:** with a broken address, Node.js would have printed the whole address with the password into the log. Now the server gives a clear message without it.
- **Checked on the live app with a script and three users:** upload of a Word file, sharing, view only, two saves at the same moment, download, no access for strangers. The test document was deleted afterwards.

## 6. My own test, and the changes from it

- **My decision:** test the second user on a phone, not in a second window: "A phone will be better, a different device".
- **Asked:** I went through a test list from Claude and sent back screenshots and issues, for example: "2 meeting notes, the second one I uploaded, shouldnt it ask something it it already exists or reveiw and merge" and "when I just upload, it should be uploaded just now and not changed just now".
- **Built:** the question "Replace, Keep both or Cancel", the file type next to every name, a list of people and question windows in the app's own style, "Uploaded" or "Created" until somebody really changes the text, and who made the last change.
- **Asked about the scope:** "tutorial, was added by ben, should we do the "added by ben" annotation? or too much for this assessment"
- **Kept small:** no merging of two files, and no author on every line. Both need a version history first.
- **Wrong, and how it was found:** with the new file type the header no longer fit on a phone, and the list became too wide. A look at phone size showed it. The title now has its own line there.
- **Checked:** two new tests (16 in total), and each change in the browser. The local database was updated without losing documents.

## 7. Own accounts

- **Asked:** "also what about create new user? with just simple username@example.com and password, so that anyone can create with their own or pick up the existing ones"
- **Built:** a form on the sign-in page, passwords stored only as a slow hash, a limit for wrong passwords. The demo people keep their one-click sign-in.
- **Thought of on the way:** until now the server listed all people for the sign-in page. With real accounts that would have shown their emails to everybody, so it now lists only the demo people.
- **Checked:** one new test (17 in total), and in the browser: create, sign out, wrong password, sign in again.
- **Left out:** email confirmation and "forgot password".

## 8. Font size

- **Asked:** "also add fontsize to editing"
- **Built:** a size menu in the toolbar. Only sizes from a fixed list are allowed, and the server checks that, because the value ends up in the page's styling.
- **Checked:** one new test (18 in total), and in the browser.

## 9. Tags only for uploaded files

- **Rejected:** Claude had put a "TeamDocs" tag on every document that was written in the app. I had to ask what it means, so it would have confused others too. I had it removed.
- **Tried and changed back:** the ending directly after the name, such as "meeting-notes.md". After that I preferred the small tag.
- **Now:** uploaded documents show MD, TXT or DOCX as a tag. Documents written in the app show nothing.

## 10. Download as Word, Markdown or text

- **Asked:** "how about download button asks, download as, and then md, or docx or txt"
- **Built:** the button now asks for the type. The same three types work for upload and download.
- **Checked:** a test uploads a document, downloads it as Word, uploads that file again and compares both. Special cases such as unsafe links and control characters were checked with a script.
- **After this:** no more features. The remaining time goes into the video and the hand-in.

## 11. Teammates see each other

- **Found by me:** "I tested create an account and then the new person is seen nowwhere, nor does he see existing teammates nor do existing teamates see him or share docs with him, this is a bug or a flaw"
- **Reason:** Claude had left new accounts out of every list to protect their emails. Sharing worked only for somebody who knew the exact email. For a team tool that was the wrong decision.
- **Now:** signed-in people see the whole team on the start page and when sharing. Before signing in, only the demo people are shown. The form says that teammates will see the name and email.
- **Also:** the start page now looks for newly shared documents and new teammates every ten seconds. Before, it needed a reload.
- **Checked:** a test for both directions: old account to new account and back. The start page was checked in the browser.
- **My last test round:** team list, sharing in both directions, view only, a real Word file, a download opened in Word, signing in again. All fine.
