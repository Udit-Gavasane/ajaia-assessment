import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';

let server, base, db;
before(async () => {
  db = await openDb(); // an empty database in memory, filled with the demo users
  server = createApp(db).listen(0);
  await new Promise((ready) => server.once('listening', ready));
  base = `http://localhost:${server.address().port}/api`;
});
after(async () => {
  server.close();
  await db.close();
});

// Signs a demo user in and returns a function that sends requests as this user.
async function signIn(name) {
  const res = await fetch(`${base}/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: `${name}@example.com` }),
  });
  assert.equal(res.status, 201);
  const cookie = res.headers.get('set-cookie').split(';')[0];
  const send = async (method, path, body) => {
    const form = body instanceof FormData;
    const answer = await fetch(base + path, {
      method,
      headers: { cookie, ...(form ? {} : { 'Content-Type': 'application/json' }) },
      body: form || body === undefined ? body : JSON.stringify(body),
    });
    const text = await answer.text();
    return { status: answer.status, body: text ? JSON.parse(text) : null };
  };
  send.download = (path) => fetch(base + path, { headers: { cookie } });
  return send;
}

const doc = (...content) => ({ type: 'doc', content });
const paragraph = (text, ...marks) => ({ type: 'paragraph', content: [{ type: 'text', text, ...(marks.length && { marks: marks.map((type) => ({ type })) }) }] });
const upload = (as, name, data, existing) => {
  const form = new FormData();
  form.append('file', new Blob([data]), name);
  return as('POST', `/documents/import${existing ? `?existing=${existing}` : ''}`, form);
};

test('without signing in, nothing can be read', async () => {
  assert.equal((await fetch(`${base}/documents`)).status, 401);
  assert.equal((await fetch(`${base}/documents`, { headers: { cookie: 'session=made-up' } })).status, 401);
});

test('own accounts: a password is needed, and emails of real people are not listed', async () => {
  const post = (path, body) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const dora = { name: 'Dora', email: 'Dora@Example.com', password: 'long enough' };

  const created = await post('/users', dora);
  const text = await created.text();
  assert.equal(created.status, 201);
  assert.ok(created.headers.get('set-cookie'), 'signed in right away');
  assert.deepEqual(Object.keys(JSON.parse(text)).sort(), ['email', 'id', 'name'], 'the password hash stays on the server');
  assert.notEqual((await db.query("SELECT password_hash FROM users WHERE email = 'dora@example.com'")).rows[0].password_hash, dora.password);

  assert.equal((await post('/users', dora)).status, 409, 'an email can be used once');
  assert.equal((await post('/users', { ...dora, email: 'asha@example.com' })).status, 409, 'demo people cannot be taken over');
  assert.equal((await post('/users', { ...dora, email: 'no-email' })).status, 400);
  assert.equal((await post('/users', { ...dora, email: 'x@example.com', password: 'short' })).status, 400);
  assert.equal((await post('/users', { ...dora, email: 'x@example.com', name: ' ' })).status, 400);

  assert.equal((await post('/session', { email: 'dora@example.com', password: 'long enough' })).status, 201);
  assert.equal((await post('/session', { email: 'dora@example.com' })).status, 401, 'no one-click sign-in for real accounts');
  const [wrongPassword, unknownEmail] = await Promise.all([{ email: 'dora@example.com', password: 'wrong one' }, { email: 'nobody@example.com', password: 'wrong one' }].map((b) => post('/session', b).then((r) => r.text())));
  assert.equal(wrongPassword, unknownEmail, 'the answer does not tell whether an email exists');

  const listed = await (await fetch(`${base}/users`)).json();
  assert.deepEqual(listed.map((u) => u.email), ['asha@example.com', 'ben@example.com', 'chloe@example.com']);

  // Signed-in teammates find each other and can share in both directions.
  assert.equal((await fetch(`${base}/people`)).status, 401);
  const asha = await signIn('asha');
  const seenByAsha = (await asha('GET', '/people')).body;
  assert.deepEqual(seenByAsha.map((p) => p.name), ['Ben Carter', 'Chloe Martin', 'Dora']);
  assert.deepEqual(Object.keys(seenByAsha[2]).sort(), ['email', 'id', 'name']);
  const { id } = (await asha('POST', '/documents', {})).body;
  assert.equal((await asha('PUT', `/documents/${id}/shares`, { email: 'dora@example.com', role: 'viewer' })).status, 200);

  const cookie = created.headers.get('set-cookie').split(';')[0];
  const asDora = async (method, path, body) => (await fetch(base + path, { method, headers: { cookie, 'Content-Type': 'application/json' }, body: body && JSON.stringify(body) })).json();
  assert.deepEqual((await asDora('GET', '/people')).map((p) => p.name), ['Asha Patel', 'Ben Carter', 'Chloe Martin']);
  assert.ok((await asDora('GET', '/documents')).shared.some((d) => d.id === id));
  const hers = await asDora('POST', '/documents', { title: 'From Dora' });
  await asDora('PUT', `/documents/${hers.id}/shares`, { email: 'asha@example.com', role: 'editor' });
  assert.ok((await asha('GET', '/documents')).body.shared.some((d) => d.id === hers.id && d.ownerName === 'Dora'));

  for (let i = 0; i < 10; i += 1) await post('/session', { email: 'dora@example.com', password: 'guess' });
  assert.equal((await post('/session', { email: 'dora@example.com', password: 'long enough' })).status, 429, 'guessing is stopped');
});

test('the uptime check reads the database but gives nothing away', async () => {
  const res = await fetch(`${base}/health/db`);
  assert.deepEqual([res.status, await res.json()], [200, { ok: true }]);
  assert.equal((await fetch(`${base}/health/db`, { method: 'HEAD' })).status, 200);

  const broken = createApp({ query: async () => { throw new Error('password=secret'); } }).listen(0);
  await new Promise((ready) => broken.once('listening', ready));
  const down = await fetch(`http://localhost:${broken.address().port}/api/health/db`);
  assert.deepEqual([down.status, await down.json()], [503, { ok: false }]);
  broken.close();
});

test('a document keeps its title and formatting', async () => {
  const asha = await signIn('asha');
  const { status, body: created } = await asha('POST', '/documents', {});
  assert.equal(status, 201);
  assert.equal(created.title, 'Untitled document');

  const content = doc(
    { type: 'heading', attrs: { level: 2 }, content: [{ type: 'text', text: 'Plan' }] },
    paragraph('important', 'bold', 'italic', 'underline'),
    { type: 'bulletList', content: [{ type: 'listItem', content: [paragraph('one')] }] },
  );
  assert.equal((await asha('PATCH', `/documents/${created.id}`, { title: '  My plan ', content, version: 1 })).status, 200);

  const { body: opened } = await asha('GET', `/documents/${created.id}`);
  assert.equal(opened.title, 'My plan');
  assert.equal(opened.version, 2);
  assert.equal(opened.content.content[0].attrs.level, 2);
  assert.deepEqual(opened.content.content[1].content[0].marks.map((m) => m.type).sort(), ['bold', 'italic', 'underline']);
  assert.equal(opened.content.content[2].type, 'bulletList');
});

test('font sizes are kept, but only sizes from the list', async () => {
  const asha = await signIn('asha');
  const { id } = (await asha('POST', '/documents', {})).body;
  const sized = (fontSize) => doc({ type: 'paragraph', content: [{ type: 'text', text: 'Big', marks: [{ type: 'textStyle', attrs: { fontSize } }] }] });
  assert.equal((await asha('PATCH', `/documents/${id}`, { content: sized('24px'), version: 1 })).status, 200);
  assert.equal((await asha('GET', `/documents/${id}`)).body.content.content[0].content[0].marks[0].attrs.fontSize, '24px');
  assert.equal((await asha('PATCH', `/documents/${id}`, { content: sized('9px; position: fixed'), version: 2 })).status, 400);
  assert.equal(await (await asha.download(`/documents/${id}/download?as=md`)).text(), 'Big\n');

  const file = await upload(asha, 'sizes.md', '<span style="font-size: 30px">large</span> and <span style="font-size: 999px">huge</span>');
  const saved = JSON.stringify((await asha('GET', `/documents/${file.body.id}`)).body.content);
  assert.match(saved, /30px/);
  assert.match(saved, /huge/);
  assert.doesNotMatch(saved, /999/);
});

test('sharing: stranger, viewer, editor and owner each get exactly their rights', async () => {
  const [asha, ben, chloe] = await Promise.all(['asha', 'ben', 'chloe'].map(signIn));
  const { id } = (await asha('POST', '/documents', { title: 'Secret' })).body;
  const path = `/documents/${id}`;
  const change = (version) => ({ content: doc(paragraph('changed')), version });

  // Stranger: the document does not seem to exist.
  assert.equal((await ben('GET', path)).status, 404);
  assert.equal((await ben('PATCH', path, change(1))).status, 404);

  // Viewer: may read, may not change, share or delete.
  assert.equal((await asha('PUT', `${path}/shares`, { email: 'Ben@example.com', role: 'viewer' })).status, 200);
  assert.equal((await ben('GET', path)).body.role, 'viewer');
  assert.equal((await ben('PATCH', path, change(1))).status, 403);
  assert.equal((await ben('PATCH', path, { title: 'Mine now' })).status, 403);
  assert.equal((await ben('PUT', `${path}/shares`, { email: 'chloe@example.com', role: 'editor' })).status, 403);

  // Editor: may change, still may not share or delete.
  const { body: shares } = await asha('PUT', `${path}/shares`, { email: 'ben@example.com', role: 'editor' });
  assert.deepEqual(shares.map((s) => [s.name, s.role]), [['Ben Carter', 'editor']]);
  assert.equal((await ben('PATCH', path, change(1))).status, 200);
  assert.equal((await ben('DELETE', path)).status, 403);

  // The lists keep owned and shared documents apart.
  const lists = (await ben('GET', '/documents')).body;
  assert.ok(lists.shared.some((d) => d.id === id && d.ownerName === 'Asha Patel'));
  assert.ok(!lists.owned.some((d) => d.id === id));
  assert.ok(!(await chloe('GET', '/documents')).body.shared.some((d) => d.id === id));

  // Access can be taken away again, and the owner can delete.
  assert.deepEqual((await asha('DELETE', `${path}/shares/${shares[0].id}`)).body, []);
  assert.equal((await ben('GET', path)).status, 404);
  assert.equal((await asha('DELETE', path)).status, 204);
  assert.equal((await asha('GET', path)).status, 404);
});

test('two people saving at once: nobody is overwritten silently', async () => {
  const [asha, ben] = await Promise.all(['asha', 'ben'].map(signIn));
  const { id } = (await asha('POST', '/documents', {})).body;
  await asha('PUT', `/documents/${id}/shares`, { email: 'ben@example.com', role: 'editor' });

  const answers = await Promise.all([asha, ben].map((as, i) => as('PATCH', `/documents/${id}`, { content: doc(paragraph(`from ${i}`)), version: 1 })));
  assert.deepEqual(answers.map((a) => a.status).sort(), [200, 409]);
  const winner = answers.findIndex((a) => a.status === 200);
  const saved = (await asha('GET', `/documents/${id}`)).body;
  assert.equal(saved.content.content[0].content[0].text, `from ${winner}`);
  assert.match(answers[1 - winner].body.error, /changed this document in the meantime/);

  // The same save sent twice (its first answer got lost) is not a conflict.
  const again = await asha('PATCH', `/documents/${id}`, { content: saved.content, version: 1 });
  assert.deepEqual([again.status, again.body.version], [200, 2]);

  // An open page that is up to date does not get the text again.
  assert.equal((await ben('GET', `/documents/${id}?since=2`)).body.content, undefined);
  assert.ok((await ben('GET', `/documents/${id}?since=1`)).body.content);
});

test('files become editable documents', async () => {
  const asha = await signIn('asha');
  const open = async (res) => {
    assert.equal(res.status, 201);
    return (await asha('GET', `/documents/${res.body.id}`)).body;
  };

  const md = await open(await upload(asha, 'meeting-notes.md', readFileSync('samples/meeting-notes.md')));
  assert.equal(md.title, 'meeting-notes');
  assert.deepEqual(md.content.content.map((n) => n.type), ['heading', 'paragraph', 'heading', 'orderedList', 'heading', 'bulletList', 'blockquote']);

  const txt = await open(await upload(asha, 'plain-list.TXT', readFileSync('samples/plain-list.txt')));
  assert.equal(txt.content.content.length, 3);
  assert.equal(txt.content.content[1].content.filter((n) => n.type === 'hardBreak').length, 2);

  const docx = await open(await upload(asha, 'Résumé brief.docx', readFileSync('samples/project-brief.docx')));
  assert.equal(docx.title, 'Résumé brief');
  const json = JSON.stringify(docx.content);
  for (const type of ['heading', 'bulletList', 'orderedList', 'bold', 'italic', 'underline']) assert.ok(json.includes(`"${type}"`), type);
  assert.ok(json.includes('5,000 dollars'), 'the text inside a table is kept');
});

test('uploading the same file again asks first, then replaces it or keeps both', async () => {
  const [chloe, ben] = await Promise.all(['chloe', 'ben'].map(signIn));
  const mine = async () => (await chloe('GET', '/documents')).body.owned;
  const { id } = (await upload(chloe, 'plan.md', 'first')).body;
  await chloe('PUT', `/documents/${id}/shares`, { email: 'ben@example.com', role: 'viewer' });

  const asked = await upload(chloe, 'Plan.md', 'second');
  assert.equal(asked.status, 409);
  assert.equal(asked.body.existing.id, id);
  assert.equal((await mine()).length, 1, 'nothing is stored before the answer');
  assert.equal((await upload(chloe, 'plan.txt', 'another type is another file')).status, 201);
  assert.equal((await upload(ben, 'plan.md', 'another person')).status, 201);

  assert.equal((await upload(chloe, 'plan.md', 'second', 'copy')).body.title, 'plan (2)');
  assert.equal((await upload(chloe, 'plan.md', 'third', 'copy')).body.title, 'plan (3)');

  assert.equal((await upload(chloe, 'plan.md', 'new text', 'replace')).body.id, id);
  const seenByBen = (await ben('GET', `/documents/${id}`)).body;
  assert.equal(seenByBen.content.content[0].content[0].text, 'new text', 'shared people keep access');
  assert.equal(seenByBen.version, 2);
});

test('an uploaded document counts as changed only after a real change', async () => {
  const [asha, ben] = await Promise.all(['asha', 'ben'].map(signIn));
  const { id } = (await upload(asha, 'fresh.txt', 'hello')).body;
  const inList = async () => (await asha('GET', '/documents')).body.owned.find((d) => d.id === id);
  assert.deepEqual([(await inList()).changed, (await inList()).fileType], [false, 'txt']);
  await asha('PUT', `/documents/${id}/shares`, { email: 'ben@example.com', role: 'editor' });
  assert.equal((await inList()).changed, false, 'sharing is not a change of the text');
  await ben('PATCH', `/documents/${id}`, { content: doc(paragraph('hello Asha')), version: 1 });
  assert.deepEqual([(await inList()).changed, (await inList()).updatedBy], [true, 'Ben Carter']);
});

test('a downloaded Markdown file is the same as the uploaded one', async () => {
  const [asha, ben] = await Promise.all(['asha', 'ben'].map(signIn));
  const original = readFileSync('samples/meeting-notes.md', 'utf8').replaceAll('\r\n', '\n');
  const { id } = (await upload(asha, 'notes: week 1.md', original)).body;
  const file = await asha.download(`/documents/${id}/download?as=md`);
  assert.equal(file.headers.get('content-disposition'), 'attachment; filename="notes week 1.md"');
  assert.equal(await file.text(), original);
  assert.equal((await ben.download(`/documents/${id}/download?as=md`)).status, 404, 'not for strangers');
});

test('a downloaded Word file can be uploaded again with the same structure', async () => {
  const asha = await signIn('asha');
  const source = '# Title\n\n**Bold**, *italic*, <u>under</u> and [a link](https://example.com/)\n\n1. one\n2. two\n   - inner\n\nBetween\n\n1. again one\n\n> A quote\n';
  const { id } = (await upload(asha, 'round-trip.md', source)).body;
  const word = await asha.download(`/documents/${id}/download?as=docx`);
  assert.equal(word.headers.get('content-disposition'), 'attachment; filename=round-trip.docx');
  const again = (await upload(asha, 'round-trip.docx', await word.arrayBuffer())).body;
  assert.equal(await (await asha.download(`/documents/${again.id}/download?as=md`)).text(), source);

  const text = await (await asha.download(`/documents/${id}/download?as=txt`)).text();
  assert.equal(text, 'Title\n\nBold, italic, under and a link\n\n1. one\n2. two\n   - inner\n\nBetween\n\n1. again one\n\nA quote\n');
  assert.equal((await asha.download(`/documents/${id}/download?as=exe`)).status, 400);
  assert.equal((await asha.download(`/documents/${id}/download?as=constructor`)).status, 400);
});

test('dangerous or broken files are refused or cleaned', async () => {
  const asha = await signIn('asha');
  const evil = await upload(asha, 'evil.md', 'Hi <script>alert(1)</script><img src=x onerror=alert(2)> [click](javascript:alert(3))');
  assert.equal(evil.status, 201);
  const saved = JSON.stringify((await asha('GET', `/documents/${evil.body.id}`)).body.content);
  assert.doesNotMatch(saved, /script|onerror|image/);

  assert.equal((await upload(asha, 'photo.png', 'x')).status, 415);
  assert.equal((await upload(asha, 'empty.txt', '')).status, 400);
  assert.equal((await upload(asha, 'fake.docx', 'not a Word file')).status, 400);
  assert.equal((await upload(asha, 'binary.txt', new Uint8Array([1, 0, 2]))).status, 400);
  assert.equal((await upload(asha, 'big.txt', 'x'.repeat(2 * 1024 * 1024 + 1))).status, 413);
});

test('bad input gets a clear answer instead of a crash', async () => {
  const asha = await signIn('asha');
  const { id } = (await asha('POST', '/documents', {})).body;
  const path = `/documents/${id}`;
  assert.equal((await asha('PATCH', path, {})).status, 400);
  assert.equal((await asha('PATCH', path, { title: 'x'.repeat(201) })).status, 400);
  assert.equal((await asha('PATCH', path, { content: doc(paragraph('no version')) })).status, 400);
  assert.equal((await asha('PATCH', path, { content: { type: 'doc', content: [{ type: 'iframe' }] }, version: 1 })).status, 400);
  assert.equal((await asha('PATCH', path, { content: doc(paragraph('nul \0 and typed \\u0000')), version: 1 })).status, 200);
  assert.equal((await asha('GET', path)).body.content.content[0].content[0].text, 'nul \uFFFD and typed \\u0000');
  assert.equal((await asha('GET', '/documents/not-an-id')).status, 404);
  assert.equal((await asha('PUT', `${path}/shares`, { email: 'nobody@example.com', role: 'viewer' })).status, 404);
  assert.equal((await asha('PUT', `${path}/shares`, { email: 'ben@example.com', role: 'king' })).status, 400);
  assert.equal((await asha('PUT', `${path}/shares`, { email: 'asha@example.com', role: 'viewer' })).status, 400);
  assert.equal((await asha('GET', '/nothing-here')).status, 404);
});
