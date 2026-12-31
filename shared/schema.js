import { FontSize, TextStyle } from '@tiptap/extension-text-style';
import StarterKit from '@tiptap/starter-kit';

export const FONT_SIZES = [12, 14, 16, 18, 20, 24, 30, 36, 48].map((size) => `${size}px`);

// Only sizes from the list. The value ends up in a style attribute, so free text would let somebody
// restyle the page of the next reader. Other sizes in pasted text are dropped, the text stays.
const ListedFontSize = FontSize.extend({
  addGlobalAttributes: () => [{
    types: ['textStyle'],
    attributes: {
      fontSize: {
        default: null,
        validate: (value) => {
          if (value !== null && !FONT_SIZES.includes(value)) throw new RangeError('Unknown font size');
        },
        parseHTML: (element) => (FONT_SIZES.includes(element.style.fontSize) ? element.style.fontSize : null),
        renderHTML: ({ fontSize }) => (fontSize ? { style: `font-size: ${fontSize}` } : {}),
      },
    },
  }],
});

// The one definition of what a document may contain. The browser edits with it, and the server
// checks every save and every imported file against it, so the two can never disagree.
export const extensions = [
  TextStyle,
  ListedFontSize,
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
