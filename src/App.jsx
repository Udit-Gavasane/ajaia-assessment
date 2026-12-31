import { useEffect, useState } from 'react';
import { addItem, listItems, removeItem, setDone } from './api.js';

export default function App() {
  const [items, setItems] = useState(null);
  const [title, setTitle] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Runs one change, then loads the list again, so the page always shows what the server has.
  async function run(change) {
    setBusy(true);
    setError('');
    try {
      await change?.();
      setItems(await listItems());
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    run();
  }, []);

  async function submit(event) {
    event.preventDefault();
    if (await run(() => addItem(title))) setTitle('');
  }

  return (
    <main>
      <h1>Starter</h1>
      <p className="lead">Page, server and database are connected. Replace this list with the real app.</p>

      <form onSubmit={submit}>
        <label htmlFor="title">New item</label>
        <div className="row">
          <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} autoComplete="off" />
          <button type="submit" disabled={busy || !title.trim()}>Add</button>
        </div>
      </form>

      {error && <p role="alert" className="error">{error}</p>}
      {!items && !error && <p>Loading…</p>}
      {items?.length === 0 && <p className="empty">Nothing here yet.</p>}

      <ul>
        {items?.map((item) => (
          <li key={item.id}>
            <label className={item.done ? 'done' : ''}>
              <input type="checkbox" checked={item.done} disabled={busy} onChange={() => run(() => setDone(item.id, !item.done))} />
              <span>{item.title}</span>
            </label>
            <button type="button" className="quiet" disabled={busy} aria-label={`Delete ${item.title}`} onClick={() => run(() => removeItem(item.id))}>
              Delete
            </button>
          </li>
        ))}
      </ul>
    </main>
  );
}
