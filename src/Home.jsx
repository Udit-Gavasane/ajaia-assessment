import { useEffect, useRef, useState } from 'react';
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '../shared/schema.js';
import { createDocument, deleteDocument, importFile, listDocuments } from './api.js';
import { Avatar, Logo, ROLE_LABEL, timeAgo } from './ui.jsx';

export default function Home({ user, go, onSignOut, onSessionLost }) {
  const [lists, setLists] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const fileInput = useRef(null);

  // Runs one action and shows its error, if there is one.
  async function run(label, action) {
    setBusy(label);
    setError('');
    try {
      await action();
    } catch (e) {
      if (e.status === 401) return onSessionLost();
      setError(e.message);
    }
    setBusy('');
  }

  const load = async () => setLists(await listDocuments());
  useEffect(() => {
    document.title = 'TeamDocs';
    run('load', load);
  }, []);

  function upload(event) {
    const file = event.target.files[0];
    event.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    if (!UPLOAD_TYPES.some((type) => file.name.toLowerCase().endsWith(type))) return setError(`Only ${UPLOAD_TYPES.join(', ')} files can be uploaded.`);
    if (file.size > MAX_UPLOAD_BYTES) return setError('This file is too big. The limit is 2 MB.');
    run('upload', async () => go(`/d/${(await importFile(file)).id}`));
  }

  function remove(doc) {
    const others = doc.shareCount ? ` ${doc.shareCount === 1 ? '1 other person loses' : `${doc.shareCount} other people lose`} access too.` : '';
    if (!window.confirm(`Delete "${doc.title}" forever?${others}`)) return;
    run('delete', async () => {
      await deleteDocument(doc.id);
      await load();
    });
  }

  const open = (event, id) => {
    if (event.ctrlKey || event.metaKey || event.shiftKey) return; // let the browser open a new tab
    event.preventDefault();
    go(`/d/${id}`);
  };

  const row = (doc) => (
    <li key={doc.id}>
      <a href={`/d/${doc.id}`} onClick={(e) => open(e, doc.id)}>
        <strong>{doc.title}</strong>
        <small>
          {doc.role !== 'owner' && `Owned by ${doc.ownerName} · `}
          Changed {timeAgo(doc.updatedAt)}
          {doc.role === 'owner' && doc.shareCount > 0 && ` · Shared with ${doc.shareCount}`}
        </small>
      </a>
      {doc.role === 'owner'
        ? <button type="button" className="quiet" disabled={!!busy} aria-label={`Delete ${doc.title}`} onClick={() => remove(doc)}>Delete</button>
        : <span className={`badge ${doc.role}`}>{ROLE_LABEL[doc.role]}</span>}
    </li>
  );

  return (
    <>
      <header className="bar">
        <Logo />
        <span className="who"><Avatar name={user.name} /> <span className="wide">{user.name}</span></span>
        <button type="button" className="quiet" onClick={onSignOut}>Switch user</button>
      </header>
      <main className="home">
        <div className="actions">
          <button type="button" disabled={!!busy} onClick={() => run('create', async () => go(`/d/${(await createDocument()).id}`))}>New document</button>
          <button type="button" className="second" disabled={!!busy} onClick={() => fileInput.current.click()}>
            {busy === 'upload' ? 'Uploading…' : 'Upload a file'}
          </button>
          <input ref={fileInput} type="file" hidden accept={UPLOAD_TYPES.join(',')} onChange={upload} aria-label="File to upload" />
          <small className="soft">A file becomes a new document. Allowed: .txt, .md and .docx, up to 2 MB. Pictures are left out.</small>
        </div>
        {error && <p role="alert" className="error box">{error}</p>}

        <section>
          <h2>My documents</h2>
          {!lists && !error && <p className="soft">Loading…</p>}
          {lists?.owned.length === 0 && <p className="empty">You have no documents yet. Create one or upload a file.</p>}
          <ul className="docs">{lists?.owned.map(row)}</ul>
        </section>
        <section>
          <h2>Shared with me</h2>
          {lists?.shared.length === 0 && <p className="empty">Nobody has shared a document with you yet.</p>}
          <ul className="docs">{lists?.shared.map(row)}</ul>
        </section>
      </main>
    </>
  );
}
