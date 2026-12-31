import { EditorContent, useEditor } from '@tiptap/react';
import { useEffect, useRef, useState } from 'react';
import { extensions, MAX_TITLE } from '../shared/schema.js';
import { createDocument, openDocument, saveDocument } from './api.js';
import { createAutosave } from './autosave.js';
import ShareDialog from './ShareDialog.jsx';
import Toolbar from './Toolbar.jsx';
import { Ask, Avatar, extensionOf, ROLE_LABEL, TypeTag } from './ui.jsx';

const CHECK_EVERY = 5000; // how often an open page asks for changes by others
const STATE_LABEL = {
  saved: 'Saved',
  unsaved: 'Not saved yet',
  saving: 'Saving…',
  offline: 'No connection, trying again…',
  refused: 'Not saved',
  conflict: 'Not saved',
};

export default function EditorPage({ id, user, go }) {
  const [doc, setDoc] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    openDocument(id).then((d) => active && setDoc(d), (e) => active && setError(e.message));
    return () => { active = false; };
  }, [id]);

  if (error) {
    return (
      <main className="center">
        <h1>Not available</h1>
        <p role="alert">{error}</p>
        <button type="button" onClick={() => go('/')}>Back to my documents</button>
      </main>
    );
  }
  if (!doc) return <main className="center"><p className="soft">Opening…</p></main>;
  return <OpenDocument first={doc} user={user} go={go} />;
}

function OpenDocument({ first, user, go }) {
  const { id } = first;
  const [role, setRole] = useState(first.role);
  const [title, setTitle] = useState(first.title);
  const [shares, setShares] = useState(first.shares);
  const [save, setSave] = useState({ state: 'saved' });
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [sharing, setSharing] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const [lastBy, setLastBy] = useState({ id: first.updatedById, name: first.updatedBy }); // who made the last change
  const savedTitle = useRef(first.title);
  const typedTitle = useRef(first.title); // always the newest title, also inside timers
  typedTitle.current = title;
  const titleIsSaved = () => (typedTitle.current.trim() || savedTitle.current) === savedTitle.current;
  const titleInput = useRef(null);
  const autosave = useRef(null);
  const canEdit = role !== 'viewer';

  const editor = useEditor({
    extensions,
    content: first.content,
    editable: canEdit,
    autofocus: canEdit ? 'end' : false,
    editorProps: { attributes: { class: 'page', 'aria-label': 'Document text' } },
    onUpdate: () => autosave.current?.changed(),
  });

  useEffect(() => { document.title = `${title || 'Untitled document'}${extensionOf(first)} · TeamDocs`; }, [title]);
  useEffect(() => { editor.setEditable(canEdit, false); }, [editor, canEdit]);

  // Puts a version from the server into the editor, without making it an "undo" step.
  function show(latest) {
    const { from, to } = editor.state.selection;
    editor.chain().setMeta('addToHistory', false).setContent(latest.content, { emitUpdate: false }).run();
    const end = editor.state.doc.content.size;
    editor.commands.setTextSelection({ from: Math.min(from, end), to: Math.min(to, end) });
    autosave.current.reset(latest.version);
  }

  function takeDetails(latest) {
    setRole(latest.role);
    setShares(latest.shares);
    setLastBy({ id: latest.updatedById, name: latest.updatedBy });
    if (document.activeElement !== titleInput.current && titleIsSaved()) {
      savedTitle.current = latest.title;
      setTitle(latest.title);
    }
  }

  // Autosave, and the check for changes by others.
  useEffect(() => {
    const saver = createAutosave({
      version: first.version,
      read: () => editor.getJSON(),
      send: async (content, version) => {
        const saved = await saveDocument(id, { content, version });
        setLastBy(user);
        return saved;
      },
      onState: (state, message) => setSave({ state, message }),
    });
    autosave.current = saver;
    let active = true;

    async function check() {
      if (document.hidden) return;
      try {
        const latest = await openDocument(id, saver.version());
        if (!active) return;
        takeDetails(latest);
        // Only while nothing of ours is unsaved. Otherwise the next save finds the conflict.
        if (latest.content && latest.version > saver.version() && saver.isClean()) {
          show(latest);
          setNotice(`${latest.updatedBy} changed this document. You see the newest version.`);
        }
      } catch (e) {
        if (!active || ![401, 403, 404].includes(e.status)) return; // a lost connection: ask again later
        setError(e.message);
        setRole('viewer');
      }
    }
    const timer = setInterval(check, CHECK_EVERY);
    const onVisibility = () => (document.hidden ? saver.flush() : check());
    const onLeave = (event) => {
      if (saver.isClean() && titleIsSaved()) return;
      saver.flush();
      saveTitle();
      event.preventDefault(); // the browser asks before it closes the page
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('beforeunload', onLeave);
    return () => {
      active = false;
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('beforeunload', onLeave);
      if (!saver.isClean() && !editor.isDestroyed) saver.flush();
      saver.stop();
    };
  }, [editor, id]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 6000);
    return () => clearTimeout(timer);
  }, [notice]);

  // The title saves itself too, a moment after the last key.
  useEffect(() => {
    if (!canEdit || titleIsSaved()) return;
    const timer = setTimeout(saveTitle, 800);
    return () => clearTimeout(timer);
  }, [title, canEdit]);

  // An empty title is not saved: the old one comes back when the field is left.
  async function saveTitle() {
    if (titleIsSaved()) return true;
    try {
      savedTitle.current = (await saveDocument(id, { title: typedTitle.current })).title;
      setError('');
      return true;
    } catch (e) {
      setError(`The new title was not saved. ${e.message}`);
      return false;
    }
  }

  async function goHome() {
    const saved = [await saveTitle(), await autosave.current.flush()].every(Boolean);
    if (saved) go('/');
    else setLeaving(true);
  }

  // Saves first, so the file holds what is on the screen.
  async function download(type) {
    setDownloading(false);
    if (!type) return;
    if (canEdit && !(await autosave.current.flush())) return setError('Please wait until your changes are saved, then download again.');
    const link = document.createElement('a');
    link.href = `/api/documents/${id}/download?as=${type}`;
    link.download = '';
    link.click();
  }

  async function loadTheirs() {
    try {
      const latest = await openDocument(id);
      show(latest);
      takeDetails(latest);
    } catch (e) {
      setError(e.message);
    }
  }

  async function keepMineAsCopy() {
    try {
      const copy = await createDocument({ title: `${title.slice(0, MAX_TITLE - 10)} (my copy)`, content: editor.getJSON() });
      autosave.current.reset(autosave.current.version());
      go(`/d/${copy.id}`);
    } catch (e) {
      setError(e.message);
    }
  }

  return (
    <>
      <div className="top">
      <header className="bar document">
        <button type="button" className="quiet" onClick={goHome} aria-label="Back to my documents">←<span className="wide"> Documents</span></button>
        <div className="title-box">
          <input
            ref={titleInput}
            className="title"
            aria-label="Document title"
            value={title}
            maxLength={MAX_TITLE}
            readOnly={!canEdit}
            onChange={(e) => setTitle(e.target.value)}
            onBlur={() => {
              if (!canEdit) return;
              if (!title.trim()) setTitle(savedTitle.current);
              else saveTitle();
            }}
            onKeyDown={(e) => {
              if (e.key !== 'Enter') return;
              e.preventDefault();
              editor.commands.focus();
            }}
          />
          <TypeTag type={first.fileType} />
        </div>
        {lastBy.id !== user.id && <span className="state wide">Last change: {lastBy.name}</span>}
        {canEdit && <span className={`state ${save.state}`} role="status">{STATE_LABEL[save.state]}</span>}
        <button type="button" className="quiet" onClick={() => setDownloading(true)} aria-label="Download" title="Download">↓<span className="wide"> Download</span></button>
        {role === 'owner'
          ? <button type="button" onClick={() => setSharing(true)}>Share{shares.length > 0 && ` (${shares.length})`}</button>
          : <span className={`badge ${role}`}>{ROLE_LABEL[role]}<span className="wide"> · from {first.ownerName}</span></span>}
        <Avatar name={user.name} />
      </header>

      {canEdit && <Toolbar editor={editor} />}

      {error && <p role="alert" className="banner bad">{error}</p>}
      {save.state === 'refused' && <p role="alert" className="banner bad">Your changes are not saved. {save.message}</p>}
      {save.state === 'conflict' && (
        <div role="alert" className="banner bad">
          <p>{save.message} Your last changes are not saved yet. What do you want to do?</p>
          <button type="button" onClick={keepMineAsCopy}>Keep mine as a copy</button>
          <button type="button" className="second" onClick={loadTheirs}>Drop mine, load the newest</button>
        </div>
      )}
      {notice && save.state !== 'conflict' && <p role="status" className="banner">{notice}</p>}
      </div>

      <main className="desk"><EditorContent editor={editor} /></main>
      {sharing && <ShareDialog doc={{ id, title, fileType: first.fileType }} user={user} shares={shares} onShares={setShares} onClose={() => setSharing(false)} />}
      {downloading && (
        <Ask
          title="Download as"
          choices={[{ value: 'txt', label: 'Text (.txt)', look: 'second' }, { value: 'md', label: 'Markdown (.md)', look: 'second' }, { value: 'docx', label: 'Word (.docx)' }]}
          onAnswer={download}
        >
          Word keeps the formatting. Markdown leaves out font sizes. Text keeps only the words and lists.
        </Ask>
      )}
      {leaving && (
        <Ask title="Leave without saving?" choices={[{ value: 'leave', label: 'Leave anyway', look: 'danger' }]} onAnswer={(value) => (value ? go('/') : setLeaving(false))}>
          Your last changes are not saved yet and would be lost.
        </Ask>
      )}
    </>
  );
}
