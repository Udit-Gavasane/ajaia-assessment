import { generateJSON } from '@tiptap/html/server';
import mammoth from 'mammoth';
import { marked } from 'marked';
import { extname } from 'node:path';
import { EMPTY_CONTENT, extensions, MAX_TITLE, UPLOAD_TYPES } from '../shared/schema.js';
import { HttpError } from './errors.js';

function decodeText(buffer) {
  if (buffer.includes(0)) throw new HttpError(400, 'This does not look like a text file.');
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(buffer);
  } catch {
    return new TextDecoder('windows-1252').decode(buffer); // older Windows files
  }
}

// A blank line starts a new paragraph, a single line break stays a line break.
function textToContent(text) {
  const paragraphs = text.replace(/\r\n?/g, '\n').split(/\n{2,}/).map((part) => part.replace(/^\n+|\n+$/g, '')).filter(Boolean);
  if (!paragraphs.length) return EMPTY_CONTENT;
  return {
    type: 'doc',
    content: paragraphs.map((paragraph) => ({
      type: 'paragraph',
      content: paragraph.split('\n').flatMap((line, i) => [
        ...(i ? [{ type: 'hardBreak' }] : []),
        ...(line ? [{ type: 'text', text: line }] : []),
      ]),
    })),
  };
}

async function docxToHtml(buffer) {
  try {
    const { value } = await mammoth.convertToHtml({ buffer }, { styleMap: ['u => u', "p[style-name='Quote'] => blockquote > p:fresh"] });
    return value;
  } catch {
    throw new HttpError(400, 'This Word file could not be read. It may be damaged or protected.');
  }
}

// Turns an uploaded file into a title, a file type and editor content. Whatever the editor does not know
// (images, table grids, scripts) is dropped by the shared schema; the text inside is kept.
export async function importFile(filename, buffer) {
  const type = extname(filename).toLowerCase();
  if (!UPLOAD_TYPES.includes(type)) throw new HttpError(415, `Only ${UPLOAD_TYPES.join(', ')} files can be uploaded.`);
  if (!buffer.length) throw new HttpError(400, 'This file is empty.');

  const fileType = type.slice(1);
  const title = filename.slice(0, -type.length).trim().slice(0, MAX_TITLE) || 'Untitled document';
  if (type === '.txt') return { title, fileType, content: textToContent(decodeText(buffer)) };
  const html = type === '.md' ? await marked.parse(decodeText(buffer)) : await docxToHtml(buffer);
  return { title, fileType, content: html.trim() ? generateJSON(html, extensions) : EMPTY_CONTENT };
}
