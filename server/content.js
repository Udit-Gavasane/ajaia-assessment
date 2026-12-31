import { getSchema } from '@tiptap/core';
import { extensions } from '../shared/schema.js';
import { HttpError } from './errors.js';

const schema = getSchema(extensions);
export const MAX_CONTENT_CHARS = 4_000_000;

// Postgres refuses the NUL character and broken emoji halves inside JSON, so they are replaced first.
const cleanText = (key, value) => (typeof value === 'string' ? value.toWellFormed().replaceAll('\0', '\uFFFD') : value);

// Returns the content as text for the database, or refuses it.
export function checkContent(content) {
  let json;
  try {
    const node = schema.nodeFromJSON(JSON.parse(JSON.stringify(content, cleanText)));
    node.check();
    if (node.type.name !== 'doc') throw new Error('not a document');
    json = JSON.stringify(node.toJSON());
  } catch {
    throw new HttpError(400, 'The document content is not valid.');
  }
  if (json.length > MAX_CONTENT_CHARS) throw new HttpError(413, 'This document is too long to save.');
  return json;
}
