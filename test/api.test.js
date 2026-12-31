import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../server/app.js';
import { openDb } from '../server/db.js';

let server, base;
before(async () => {
  server = createApp(openDb(':memory:')).listen(0);
  await new Promise((ready) => server.once('listening', ready));
  base = `http://localhost:${server.address().port}/api`;
});
after(() => server.close());

const send = (path, method, body) =>
  fetch(base + path, { method, headers: { 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });

test('the server answers', async () => {
  assert.deepEqual(await (await fetch(`${base}/health`)).json(), { ok: true });
});

test('an item can be added, ticked and deleted', async () => {
  const added = await send('/items', 'POST', { title: '  First  ' });
  assert.equal(added.status, 201);
  const item = await added.json();
  assert.equal(item.title, 'First');
  assert.equal(item.done, false);

  const ticked = await (await send(`/items/${item.id}`, 'PATCH', { done: true })).json();
  assert.equal(ticked.done, true);
  assert.equal((await (await fetch(`${base}/items`)).json()).length, 1);

  assert.equal((await send(`/items/${item.id}`, 'DELETE')).status, 204);
  assert.deepEqual(await (await fetch(`${base}/items`)).json(), []);
});

test('bad input gets a clear answer instead of a crash', async () => {
  assert.equal((await send('/items', 'POST', { title: '   ' })).status, 400);
  assert.equal((await send('/items', 'POST', { title: 'x'.repeat(201) })).status, 400);
  assert.equal((await send('/items/1', 'PATCH', { done: 'yes' })).status, 400);
  assert.equal((await send('/items/999', 'DELETE')).status, 404);
  assert.equal((await fetch(`${base}/nothing-here`)).status, 404);
  const broken = await fetch(`${base}/items`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{oops' });
  assert.equal(broken.status, 400);
  assert.ok((await broken.json()).error);
});
