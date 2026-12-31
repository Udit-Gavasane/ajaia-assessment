import StarterKit from '@tiptap/starter-kit';

// The one definition of what a document may contain. The browser edits with it, and the server
// checks every save and every imported file against it, so the two can never disagree.
export const extensions = [
  StarterKit.configure({
    trailingNode: false, // it would change, and so save, a document just by opening it
    heading: { levels: [1, 2, 3] },
    link: { openOnClick: 'whenNotEditable', autolink: true, defaultProtocol: 'https' },
  }),
];

export const EMPTY_CONTENT = { type: 'doc', content: [{ type: 'paragraph' }] };
export const MAX_TITLE = 200;
export const MAX_UPLOAD_BYTES = 2 * 1024 * 1024;
export const UPLOAD_TYPES = ['.txt', '.md', '.docx'];
