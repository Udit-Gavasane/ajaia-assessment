import { MarkdownManager } from '@tiptap/markdown';
import { AlignmentType, Document, ExternalHyperlink, HeadingLevel, LevelFormat, Packer, Paragraph, TextRun } from 'docx';
import { extensions } from '../shared/schema.js';

const markdown = new MarkdownManager({ extensions });
const isList = (node) => node.type === 'bulletList' || node.type === 'orderedList';

// ---------- Plain text ----------

const plain = (nodes = []) => nodes.map((n) => (n.type === 'hardBreak' ? '\n' : n.text ?? '')).join('');

function textBlock(node) {
  if (isList(node)) {
    const start = node.attrs?.start ?? 1;
    return node.content.map((item, i) => {
      const sign = node.type === 'orderedList' ? `${start + i}. ` : '- ';
      return sign + item.content.map(textBlock).join('\n').replaceAll('\n', `\n${' '.repeat(sign.length)}`);
    }).join('\n');
  }
  if (node.type === 'horizontalRule') return '---';
  if (node.type === 'blockquote') return textBlocks(node.content);
  return plain(node.content);
}
const textBlocks = (nodes) => nodes.map(textBlock).join('\n\n');

// ---------- Word ----------

const HEADINGS = { 1: HeadingLevel.HEADING_1, 2: HeadingLevel.HEADING_2, 3: HeadingLevel.HEADING_3 };
const INDENT = 720; // half an inch, in Word's unit
// Word refuses files with control characters in the text.
const cleanText = (text) => text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g, '');

function wordRuns(nodes = []) {
  return nodes.map((node) => {
    if (node.type === 'hardBreak') return new TextRun({ break: 1 });
    const marks = Object.fromEntries((node.marks ?? []).map((m) => [m.type, m.attrs ?? {}]));
    const link = /^(https?:|mailto:)/i.test(marks.link?.href ?? '') ? marks.link.href : null;
    const run = new TextRun({
      text: cleanText(node.text),
      bold: Boolean(marks.bold),
      italics: Boolean(marks.italic),
      strike: Boolean(marks.strike),
      underline: marks.underline ? {} : undefined,
      font: marks.code ? 'Consolas' : undefined,
      size: marks.textStyle?.fontSize ? parseInt(marks.textStyle.fontSize, 10) * 1.5 : undefined, // Word counts in half points
      style: link ? 'Hyperlink' : undefined,
    });
    return link ? new ExternalHyperlink({ link, children: [run] }) : run;
  });
}

async function toWord({ title, content }) {
  const numberings = []; // every numbered list gets its own, so each one starts at its own number

  function paragraphs(nodes, options = {}, level = 0) {
    return nodes.flatMap((node) => {
      if (isList(node)) return listParagraphs(node, level);
      if (node.type === 'blockquote') return paragraphs(node.content, { ...options, style: 'Quote' }, level);
      if (node.type === 'horizontalRule') return new Paragraph({ ...options, thematicBreak: true });
      if (node.type === 'codeBlock') {
        const lines = cleanText(plain(node.content)).split('\n');
        return new Paragraph({ ...options, children: lines.map((text, i) => new TextRun({ text, font: 'Consolas', break: i ? 1 : 0 })) });
      }
      return new Paragraph({ ...options, heading: node.type === 'heading' ? HEADINGS[node.attrs.level] : undefined, children: wordRuns(node.content) });
    });
  }

  function listParagraphs(list, depth) {
    const level = Math.min(depth, 8); // Word knows nine levels
    let marker = { bullet: { level } };
    if (list.type === 'orderedList') {
      const reference = `numbers-${numberings.length}`;
      numberings.push({
        reference,
        levels: [{
          level,
          format: LevelFormat.DECIMAL,
          text: `%${level + 1}.`,
          start: list.attrs?.start ?? 1,
          alignment: AlignmentType.START,
          style: { paragraph: { indent: { left: INDENT * (level + 1), hanging: INDENT / 2 } } },
        }],
      });
      marker = { numbering: { reference, level } };
    }
    return list.content.flatMap(({ content: [first, ...rest] }) => [
      ...paragraphs([first], marker, depth + 1),
      ...paragraphs(rest, { indent: { left: INDENT * (level + 1) } }, depth + 1),
    ]);
  }

  const children = paragraphs(content.content);
  return Packer.toBuffer(new Document({
    title: cleanText(title),
    creator: 'TeamDocs',
    numbering: { config: numberings },
    styles: { paragraphStyles: [{ id: 'Quote', name: 'Quote', basedOn: 'Normal', run: { italics: true, color: '566270' }, paragraph: { indent: { left: INDENT / 2 } } }] },
    sections: [{ children }],
  }));
}

// The same three types that can be uploaded.
export const EXPORTS = {
  md: { mime: 'text/markdown', write: (doc) => `${markdown.serialize(doc.content).trim()}\n` },
  txt: { mime: 'text/plain', write: (doc) => `${textBlocks(doc.content.content).trim()}\n` },
  docx: { mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', write: toWord },
};
