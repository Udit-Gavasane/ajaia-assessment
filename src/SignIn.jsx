import { useEffect, useState } from 'react';
import { listUsers, signIn } from './api.js';
import { Avatar, Logo } from './ui.jsx';

export default function SignIn({ onSignedIn }) {
  const [users, setUsers] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listUsers().then(setUsers, (e) => setError(e.message));
  }, []);

  async function choose(email) {
    setBusy(true);
    setError('');
    try {
      onSignedIn(await signIn(email));
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  return (
    <main className="center">
      <section className="signin">
        <Logo />
        <h1>Who are you?</h1>
        <p className="soft">This is a demo. Pick a person, no password needed. To try sharing, open a second person in a private window.</p>
        {error && <p role="alert" className="error">{error}</p>}
        {!users && !error && <p className="soft">Loading…</p>}
        {users?.map((user) => (
          <button key={user.id} type="button" className="person" disabled={busy} onClick={() => choose(user.email)}>
            <Avatar name={user.name} />
            <span><strong>{user.name}</strong><small>{user.email}</small></span>
          </button>
        ))}
      </section>
    </main>
  );
}
