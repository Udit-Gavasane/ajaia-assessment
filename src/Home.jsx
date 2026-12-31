import { useEffect, useRef, useState } from 'react';
import { MAX_UPLOAD_BYTES, UPLOAD_TYPES } from '../shared/schema.js';
import { createDocument, deleteDocument, importFile, listDocuments, listTeammates } from './api.js';
import { Ask, Avatar, extensionOf, Logo, ROLE_LABEL, timeAgo, TypeTag } from './ui.jsx';

export default function Home({ user, go, onSignOut, onSessionLost }) {
  const [lists, setLists] = useState(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState('');
  const [question, setQuestion] = useState(null); // { kind: 'delete', doc } or { kind: 'exists', file, doc }
  const [team, setTeam] = useState([]);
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
    const loadTeam = () => listTeammates().then(setTeam, () => {}); // the documents matter more, so no error here
    loadTeam();
    // Newly shared documents and new teammates appear without loading the page again.
    const timer = setInterval(() => {
      if (document.hidden) return;
      load().catch((e) => e.status === 401 && onSessionLost());
      loadTeam();
    }, 10_000);
    return () => clearInterval(timer);
  }, []);

  function upload(event) {
    const file = event.target.files[0];
    event.target.value = ''; // so the same file can be chosen again
    if (!file) return;
    if (!UPLOAD_TYPES.some((type) => file.name.toLowerCase().endsWith(type))) return setError(`Only ${UPLOAD_TYPES.join(', ')} files can be uploaded.`);
    if (file.size > MAX_UPLOAD_BYTES) return setError('This file is too big. The limit is 2 MB.');
    send(file);
  }

  const send = (file, existing) => run('upload', async () => {
    try {
      go(`/d/${(await importFile(file, existing)).id}`);
    } catch (e) {
      if (!e.data?.existing) throw e;
      setQuestion({ kind: 'exists', file, doc: e.data.existing });
    }
  });

  function answer(value) {
    const { kind, file, doc } = question;
    setQuestion(null);
    if (!value) return;
    if (kind === 'exists') return send(file, value);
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
        <span className="name"><strong>{doc.title}</strong><TypeTag type={doc.fileType} /></span>
        <small>
          {doc.role !== 'owner' && `Owned by ${doc.ownerName} · `}
          {doc.changed ? 'Changed' : doc.fileType ? 'Uploaded' : 'Created'} {timeAgo(doc.updatedAt)}
          {doc.changed && ` by ${doc.updatedById === user.id ? 'you' : doc.updatedBy}`}
          {doc.role === 'owner' && doc.shareCount > 0 && ` · Shared with ${doc.shareCount}`}
        </small>
      </a>
      {doc.role === 'owner'
        ? <button type="button" className="quiet" disabled={!!busy} aria-label={`Delete ${doc.title}`} onClick={() => setQuestion({ kind: 'delete', doc })}>Delete</button>
        : <span className={`badge ${doc.role}`}>{ROLE_LABEL[doc.role]}</span>}
    </li>
  );

  return (
    <>
      <header className="bar">
        <Logo />
        <span className="who"><Avatar name={user.name} /> <span className="wide">{user.name}</span></span>
        <button type="button" className="quiet" onClick={onSignOut}>Sign out</button>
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
        {team.length > 0 && (
          <section>
            <h2>My team</h2>
            <p className="soft">Open a document and click “Share” to give a teammate access.</p>
            <ul className="team">
              {team.map((p) => <li key={p.id}><Avatar name={p.name} /><span><strong>{p.name}</strong><small>{p.email}</small></span></li>)}
            </ul>
          </section>
        )}
      </main>
      {question?.kind === 'delete' && (
        <Ask title={`Delete “${question.doc.title}${extensionOf(question.doc)}”?`} choices={[{ value: 'delete', label: 'Delete', look: 'danger' }]} onAnswer={answer}>
          It cannot be brought back.{question.doc.shareCount > 0 && ' The people you shared it with lose it too.'}
        </Ask>
      )}
      {question?.kind === 'exists' && (
        <Ask
          title={`You already have “${question.doc.title}${extensionOf(question.doc)}”`}
          choices={[{ value: 'replace', label: 'Replace', look: 'second' }, { value: 'copy', label: 'Keep both' }]}
          onAnswer={answer}
        >
          “Replace” puts the new file into the existing document: its current text is lost, and people you shared it with see the new text. “Keep both” makes a second document.
        </Ask>
      )}
    </>
  );
}
