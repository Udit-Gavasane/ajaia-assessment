import { useEffect, useState } from 'react';
import { createAccount, listDemoPeople, signIn } from './api.js';
import { Avatar, Logo } from './ui.jsx';

export default function SignIn({ onSignedIn }) {
  const [people, setPeople] = useState([]);
  const [isNew, setIsNew] = useState(true); // the form: new account or existing one
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    listDemoPeople().then(setPeople, (e) => setError(e.message));
  }, []);

  async function run(action) {
    setBusy(true);
    setError('');
    try {
      onSignedIn(await action());
    } catch (e) {
      setError(e.message);
      setBusy(false);
    }
  }

  function submit(event) {
    event.preventDefault();
    const { name, email, password } = Object.fromEntries(new FormData(event.target));
    run(() => (isNew ? createAccount({ name, email, password }) : signIn(email, password)));
  }

  return (
    <main className="center">
      <section className="signin">
        <Logo />
        <h1>Try it with a demo person</h1>
        <p className="soft">One click, no password. To see sharing from both sides, sign in as a second person in a private window or on another device.</p>
        {people.map((person) => (
          <button key={person.id} type="button" className="person" disabled={busy} onClick={() => run(() => signIn(person.email))}>
            <Avatar name={person.name} />
            <span><strong>{person.name}</strong><small>{person.email}</small></span>
          </button>
        ))}

        <h2>{isNew ? 'Or create your own account' : 'Or sign in to your account'}</h2>
        <form onSubmit={submit}>
          {isNew && <label>Name<input name="name" required maxLength={60} autoComplete="name" /></label>}
          <label>Email<input name="email" type="email" required maxLength={200} placeholder="name@example.com" autoComplete="username" /></label>
          <label>
            Password
            <input key={isNew ? 'new' : 'old'} name="password" type="password" required minLength={isNew ? 8 : undefined} maxLength={200} autoComplete={isNew ? 'new-password' : 'current-password'} />
          </label>
          {isNew && <small className="soft">At least 8 characters. Your teammates here will see your name and email. This is a demo, so the email can be made up. Please do not use a password you use elsewhere.</small>}
          {error && <p role="alert" className="error">{error}</p>}
          <button type="submit" disabled={busy}>{isNew ? 'Create account' : 'Sign in'}</button>
        </form>
        <button type="button" className="quiet" onClick={() => { setIsNew(!isNew); setError(''); }}>
          {isNew ? 'I already have an account' : 'I need a new account'}
        </button>
      </section>
    </main>
  );
}
