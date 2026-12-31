import { useState } from 'react';
import { Avatar } from './ui.jsx';

// An email field that suggests people while typing. Arrow keys, Enter and Escape work as expected.
export default function PersonField({ value, onChange, people }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const search = value.trim().toLowerCase();
  const matches = people.filter((p) => p.email !== search && `${p.name} ${p.email}`.toLowerCase().includes(search));
  const visible = open && matches.length > 0;

  function choose(person) {
    onChange(person.email);
    setOpen(false);
    setActive(-1);
  }

  function onKeyDown(event) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (!visible) return setOpen(true);
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((active + step + matches.length) % matches.length);
    } else if (event.key === 'Enter' && visible && matches[active]) {
      event.preventDefault(); // choose the person first, a second Enter shares
      choose(matches[active]);
    } else if (event.key === 'Escape' && visible) {
      event.preventDefault(); // closes the list, not the whole window
      setOpen(false);
    }
  }

  return (
    <div className="person-field">
      <input
        type="email"
        required
        value={value}
        placeholder="name@example.com"
        autoComplete="off"
        role="combobox"
        aria-label="Email of the person"
        aria-expanded={visible}
        aria-controls="people"
        aria-activedescendant={visible && active >= 0 ? `person-${matches[active]?.id}` : undefined}
        onChange={(e) => { onChange(e.target.value); setOpen(true); setActive(-1); }}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
      />
      {visible && (
        <ul id="people" role="listbox" aria-label="People">
          {matches.map((p, i) => (
            <li key={p.id} id={`person-${p.id}`} role="option" aria-selected={i === active} onMouseDown={(e) => { e.preventDefault(); choose(p); }}>
              <Avatar name={p.name} />
              <span><strong>{p.name}</strong><small>{p.email}</small></span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
