import { useEffect, useRef, useState } from 'react';
import { listUsers, share, unshare } from './api.js';
import { Avatar } from './ui.jsx';

export default function ShareDialog({ doc, user, shares, onShares, onClose }) {
  const dialog = useRef(null);
  const [people, setPeople] = useState([]);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('editor');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    dialog.current.showModal();
    listUsers().then(setPeople, () => {}); // only suggestions, sharing works without them
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      onShares(await action());
      return true;
    } catch (e) {
      setError(e.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submit(event) {
    event.preventDefault();
    if (await run(() => share(doc.id, email, role))) setEmail('');
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
    } catch {
      setError('The link could not be copied. Please copy it from the address bar.');
    }
  }

  const suggestions = people.filter((p) => p.id !== user.id && !shares.some((s) => s.id === p.id));

  return (
    <dialog ref={dialog} onClose={onClose} aria-labelledby="share-title">
      <h2 id="share-title">Share “{doc.title}”</h2>
      <form onSubmit={submit}>
        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="name@example.com" aria-label="Email of the person" list="people" autoComplete="off" />
        <datalist id="people">{suggestions.map((p) => <option key={p.id} value={p.email}>{p.name}</option>)}</datalist>
        <select value={role} onChange={(e) => setRole(e.target.value)} aria-label="Access">
          <option value="editor">Can edit</option>
          <option value="viewer">View only</option>
        </select>
        <button type="submit" disabled={busy}>Share</button>
      </form>
      {error && <p role="alert" className="error">{error}</p>}

      <ul className="access">
        <li><Avatar name={user.name} /><span><strong>{user.name} (you)</strong><small>{user.email}</small></span><span className="badge owner">Owner</span></li>
        {shares.map((person) => (
          <li key={person.id}>
            <Avatar name={person.name} />
            <span><strong>{person.name}</strong><small>{person.email}</small></span>
            <select value={person.role} disabled={busy} aria-label={`Access of ${person.name}`} onChange={(e) => run(() => share(doc.id, person.email, e.target.value))}>
              <option value="editor">Can edit</option>
              <option value="viewer">View only</option>
            </select>
            <button type="button" className="quiet" disabled={busy} aria-label={`Remove ${person.name}`} onClick={() => run(() => unshare(doc.id, person.id))}>Remove</button>
          </li>
        ))}
      </ul>

      <footer>
        <button type="button" className="second" onClick={copyLink}>{copied ? 'Link copied' : 'Copy link'}</button>
        <small className="soft">The link works only for people in this list.</small>
        <button type="button" onClick={() => dialog.current.close()}>Done</button>
      </footer>
    </dialog>
  );
}
