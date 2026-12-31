import assert from 'node:assert/strict';
import { test } from 'node:test';
import { setTimeout as wait } from 'node:timers/promises';
import { createAutosave } from '../src/autosave.js';

// A pretend server with version numbers. "fail" is thrown once by the next save.
function setup() {
  const world = { text: '', stored: '', version: 1, calls: 0, states: [], fail: null };
  world.autosave = createAutosave({
    version: 1,
    delay: 5,
    retryDelay: 10,
    read: () => world.text,
    send: async (text, version) => {
      world.calls += 1;
      await wait(15);
      if (world.fail) {
        const error = world.fail;
        world.fail = null;
        throw error;
      }
      if (version !== world.version) throw Object.assign(new Error('conflict'), { status: 409 });
      world.stored = text;
      return { version: ++world.version };
    },
    onState: (state) => world.states.push(state),
  });
  world.type = (text) => {
    world.text = text;
    world.autosave.changed();
  };
  return world;
}

test('fast typing becomes one save', async () => {
  const w = setup();
  for (const text of ['H', 'He', 'Hello']) w.type(text);
  await wait(60);
  assert.deepEqual([w.calls, w.stored, w.states.at(-1)], [1, 'Hello', 'saved']);
});

test('text typed during a save is saved too, without a conflict with itself', async () => {
  const w = setup();
  w.type('first');
  await wait(12); // the first save is on its way
  w.type('first and second');
  await wait(100);
  assert.deepEqual([w.stored, w.states.at(-1), w.states.includes('conflict')], ['first and second', 'saved', false]);
});

test('a lost connection is tried again', async () => {
  const w = setup();
  w.fail = new Error('no network');
  w.type('keep me');
  await wait(120);
  assert.ok(w.states.includes('offline'));
  assert.deepEqual([w.stored, w.states.at(-1)], ['keep me', 'saved']);
});

test('a conflict stops saving until the user decides', async () => {
  const w = setup();
  w.version = 5; // someone else saved
  w.type('mine');
  await wait(60);
  w.type('mine again');
  await wait(60);
  assert.deepEqual([w.calls, w.stored, w.states.at(-1)], [1, '', 'conflict']);
  assert.equal(await w.autosave.flush(), false);

  w.autosave.reset(5);
  w.type('after loading');
  assert.equal(await w.autosave.flush(), true);
  assert.equal(w.stored, 'after loading');
});

test('leaving the page saves at once, also during a running save', async () => {
  const w = setup();
  w.type('a');
  await wait(12);
  w.type('ab');
  assert.equal(await w.autosave.flush(), true);
  assert.equal(w.stored, 'ab');
});
