import { useCallback, useEffect, useState } from 'react';
import { currentUser, signOut } from './api.js';
import EditorPage from './EditorPage.jsx';
import Home from './Home.jsx';
import SignIn from './SignIn.jsx';

// There are only two addresses: "/" is the list, "/d/<id>" is one document.
function usePath() {
  const [path, setPath] = useState(window.location.pathname);
  useEffect(() => {
    const update = () => setPath(window.location.pathname);
    window.addEventListener('popstate', update);
    return () => window.removeEventListener('popstate', update);
  }, []);
  const go = useCallback((to) => {
    window.history.pushState(null, '', to);
    setPath(to);
  }, []);
  return [path, go];
}

// All tabs of a browser share one sign-in. If it changes in one tab, the others load again,
// so a tab never shows one person while the server already sees another.
const tellOtherTabs = () => localStorage.setItem('session-changed', String(Date.now()));

export default function App() {
  const [user, setUser] = useState(undefined); // undefined: not known yet, null: signed out
  const [error, setError] = useState('');
  const [path, go] = usePath();

  useEffect(() => {
    // The server may still be starting (first run, or waking up online), so ask for up to a minute.
    let timer;
    const ask = (triesLeft) => currentUser().then(setUser, (e) => {
      if (e.status === 401) setUser(null);
      else if (triesLeft) timer = setTimeout(ask, 1500, triesLeft - 1);
      else setError(e.message);
    });
    ask(40);
    const reload = (event) => event.key === 'session-changed' && window.location.reload();
    window.addEventListener('storage', reload);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('storage', reload);
    };
  }, []);

  if (error) return <main className="center"><p role="alert" className="error">{error} Please load the page again.</p></main>;
  if (user === undefined) return <main className="center"><p className="soft">Starting…</p></main>;
  if (!user) return <SignIn onSignedIn={(u) => { tellOtherTabs(); setUser(u); }} />;

  async function leave() {
    await signOut().catch(() => {});
    tellOtherTabs();
    go('/');
    setUser(null);
  }

  const id = path.match(/^\/d\/([^/]+)$/)?.[1];
  if (id) return <EditorPage key={id} id={id} user={user} go={go} />;
  return <Home user={user} go={go} onSignOut={leave} onSessionLost={() => setUser(null)} />;
}
