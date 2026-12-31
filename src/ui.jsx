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
