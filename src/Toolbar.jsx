import { useEditorState } from '@tiptap/react';
import { FONT_SIZES } from '../shared/schema.js';

const Icon = ({ d }) => (
  <svg viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={d} /></svg>
);

export default function Toolbar({ editor }) {
  // Reads from the editor what is active at the cursor, so the buttons can show it.
  const now = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive('bold'),
      italic: e.isActive('italic'),
      underline: e.isActive('underline'),
      strike: e.isActive('strike'),
      bulletList: e.isActive('bulletList'),
      orderedList: e.isActive('orderedList'),
      blockquote: e.isActive('blockquote'),
      level: [1, 2, 3].find((level) => e.isActive('heading', { level })) ?? 0,
      size: e.getAttributes('textStyle').fontSize ?? '',
      undo: e.can().undo(),
      redo: e.can().redo(),
    }),
  });

  const chain = () => editor.chain().focus();
  const button = (label, active, run, face, disabled = false) => (
    <button
      type="button"
      title={label}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()} // keeps the text selected
      onClick={run}
    >
      {face}
    </button>
  );

  return (
    <div className="toolbar" role="toolbar" aria-label="Formatting">
      {button('Undo (Ctrl+Z)', undefined, () => chain().undo().run(), <Icon d="M7 4 3 8l4 4M3 8h9a5 5 0 0 1 0 9H8" />, !now.undo)}
      {button('Redo (Ctrl+Y)', undefined, () => chain().redo().run(), <Icon d="m13 4 4 4-4 4M17 8H8a5 5 0 0 0 0 9h4" />, !now.redo)}
      <i />
      <select
        aria-label="Text style"
        value={now.level}
        onChange={(e) => {
          const level = Number(e.target.value);
          if (level) chain().setHeading({ level }).run();
          else chain().setParagraph().run();
        }}
      >
        <option value={0}>Normal text</option>
        <option value={1}>Heading 1</option>
        <option value={2}>Heading 2</option>
        <option value={3}>Heading 3</option>
      </select>
      <select
        aria-label="Font size"
        title="Font size"
        className="size"
        value={now.size}
        onChange={(e) => {
          if (e.target.value) chain().setFontSize(e.target.value).run();
          else chain().unsetFontSize().run();
        }}
      >
        <option value="">Auto</option>
        {FONT_SIZES.map((size) => <option key={size} value={size}>{parseInt(size, 10)}</option>)}
      </select>
      <i />
      {button('Bold (Ctrl+B)', now.bold, () => chain().toggleBold().run(), <b>B</b>)}
      {button('Italic (Ctrl+I)', now.italic, () => chain().toggleItalic().run(), <em>I</em>)}
      {button('Underline (Ctrl+U)', now.underline, () => chain().toggleUnderline().run(), <u>U</u>)}
      {button('Strikethrough', now.strike, () => chain().toggleStrike().run(), <s>S</s>)}
      <i />
      {button('Bulleted list', now.bulletList, () => chain().toggleBulletList().run(), <Icon d="M8 5h9M8 10h9M8 15h9M3.5 5h.01M3.5 10h.01M3.5 15h.01" />)}
      {button('Numbered list', now.orderedList, () => chain().toggleOrderedList().run(), <Icon d="M9 5h8M9 10h8M9 15h8M3 3.5 4.5 3v4M3 12.5c0-2 2.6-1.600 2.600 0 0 1.200-2.600 2-2.600 3.500h2.800" />)}
      {button('Quote', now.blockquote, () => chain().toggleBlockquote().run(), <Icon d="M4 4v12M8 6h9M8 10h9M8 14h6" />)}
    </div>
  );
}
