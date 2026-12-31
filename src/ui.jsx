import { useEffect, useRef } from 'react';

export const Logo = () => (
  <span className="logo">
    <svg viewBox="0 0 32 32" width="26" height="26" aria-hidden="true">
      <rect x="5" y="2" width="22" height="28" rx="4" fill="currentColor" />
      <path d="M10 11h12M10 16h12M10 21h7" stroke="#fff" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
    TeamDocs
  </span>
);

export const Avatar = ({ name }) => (
  <span className="avatar" aria-hidden="true">{name.split(' ').map((part) => part[0]).join('').slice(0, 2)}</span>
);

export const ROLE_LABEL = { owner: 'Owner', editor: 'Can edit', viewer: 'View only' };

export function timeAgo(date) {
  const minutes = Math.round((Date.now() - new Date(date)) / 60000);
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 24 * 60) return `${Math.round(minutes / 60)} h ago`;
  return new Date(date).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
}

// Uploaded files show their type as a tag, such as "MD". Documents written here have none.
// Where only plain text fits (browser tab, questions), the ending ".md" is used instead.
export const extensionOf = (doc) => (doc.fileType ? `.${doc.fileType}` : '');
export const TypeTag = ({ type }) => (type ? <span className="type" title={`Made from a .${type} file`}>{type.toUpperCase()}</span> : null);

// The app's own question window. onAnswer gets the value of the button, or null for Cancel and Escape.
export function Ask({ title, children, choices, onAnswer }) {
  const dialog = useRef(null);
  useEffect(() => { dialog.current.showModal(); }, []);
  return (
    <dialog ref={dialog} className="ask" aria-labelledby="ask-title" onCancel={(e) => { e.preventDefault(); onAnswer(null); }}>
      <h2 id="ask-title">{title}</h2>
      <p>{children}</p>
      <footer>
        <button type="button" className="quiet" onClick={() => onAnswer(null)}>Cancel</button>
        {choices.map(({ value, label, look }) => (
          <button key={value} type="button" className={look} onClick={() => onAnswer(value)}>{label}</button>
        ))}
      </footer>
    </dialog>
  );
}
