// Saves a document shortly after the last change. It has no React in it, so it can be tested alone.
// Rules: only one save at a time, changes made during a save are saved right after it,
// a lost connection is retried, and a conflict stops everything until the user decides.
//
// read() returns the current content, send(content, version) saves it and returns { version }.
// States: 'saved', 'unsaved', 'saving', 'offline', 'refused', 'conflict'.
export function createAutosave({ version, read, send, onState, delay = 800, retryDelay = 4000 }) {
  let timer = null;
  let running = null;
  let dirty = false;
  let state = 'saved';

  const set = (next, message) => {
    state = next;
    onState(next, message);
  };
  const plan = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(save, ms);
  };

  function save() {
    clearTimeout(timer);
    if (running) return running;
    if (!dirty || state === 'conflict') return Promise.resolve();
    dirty = false;
    set('saving');
    running = (async () => {
      try {
        ({ version } = await send(read(), version));
        running = null;
        if (dirty) plan(0);
        else set('saved');
      } catch (error) {
        running = null;
        dirty = true;
        if (error.status === 409) set('conflict', error.message);
        else if (error.status >= 400 && error.status < 500) set('refused', error.message);
        else {
          set('offline', error.message);
          plan(retryDelay);
        }
      }
    })();
    return running;
  }

  return {
    changed() {
      dirty = true;
      if (state === 'conflict') return;
      if (!running) set('unsaved');
      plan(delay);
    },
    // Saves everything now. Returns false if something could not be saved.
    async flush() {
      if (running) await running;
      if (dirty) await save();
      return !dirty;
    },
    isClean: () => !dirty && !running,
    version: () => version,
    // Another version was loaded into the editor: go on from there.
    reset(newVersion) {
      clearTimeout(timer);
      version = newVersion;
      dirty = false;
      set('saved');
    },
    stop: () => clearTimeout(timer),
  };
}
