import JSZip from 'jszip';
import { saveAs } from 'file-saver';
import api from '../api/axios';

const word = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const xml = 'http://www.w3.org/XML/1998/namespace';
const documentPath = 'word/document.xml';

export const wordTemplateTitles = {
  purchasing: 'Purchase contract draft',
  leasing: 'Leasing contract draft',
  sla: 'Service level agreement',
};

export const masterContractDraftTitle = 'Master contract draft';

const textRuns = paragraph => [...paragraph.getElementsByTagNameNS(word, 't')];

export async function loadWordTemplate(type) {
  if (!Object.hasOwn(wordTemplateTitles, type)) throw new Error('Unknown Word template.');
  const { data } = await api.get(`/contracts/word-templates/v1/${type}`, { responseType: 'arraybuffer' });
  const zip = await JSZip.loadAsync(data);
  const document = new DOMParser().parseFromString(await zip.file(documentPath).async('string'), 'application/xml');
  if (document.querySelector('parsererror')) throw new Error('Unable to read the Word template.');
  return {
    zip,
    document,
    paragraphs: [...document.getElementsByTagNameNS(word, 'p')],
  };
}

export const paragraphText = paragraph => textRuns(paragraph).map(run => run.textContent).join('');

export function updateWordParagraph(paragraph, value) {
  const original = paragraphText(paragraph);
  if (original === value) return;

  let start = 0;
  while (start < Math.min(original.length, value.length) && original[start] === value[start]) start++;
  let oldEnd = original.length;
  let newEnd = value.length;
  while (oldEnd > start && newEnd > start && original[oldEnd - 1] === value[newEnd - 1]) {
    oldEnd--;
    newEnd--;
  }

  const runs = textRuns(paragraph);
  if (!runs.length) {
    const run = paragraph.ownerDocument.createElementNS(word, 'w:r');
    const text = paragraph.ownerDocument.createElementNS(word, 'w:t');
    text.setAttributeNS(xml, 'xml:space', 'preserve');
    text.textContent = value;
    run.appendChild(text);
    paragraph.appendChild(run);
    return;
  }

  let offset = 0;
  let inserted = false;
  for (const [index, run] of runs.entries()) {
    const text = run.textContent;
    const end = offset + text.length;
    if ((end > start || index === runs.length - 1) && offset <= oldEnd) {
      const before = text.slice(0, Math.max(0, start - offset));
      const after = text.slice(Math.max(0, oldEnd - offset));
      run.textContent = before + (inserted ? '' : value.slice(start, newEnd)) + after;
      run.setAttributeNS(xml, 'xml:space', 'preserve');
      inserted = true;
    }
    offset = end;
  }
}

export async function downloadWordDraft(type, edits, reference) {
  const { zip, document, paragraphs } = await loadWordTemplate(type);
  for (const [index, value] of Object.entries(edits)) {
    if (paragraphs[index]) updateWordParagraph(paragraphs[index], value);
  }
  zip.file(documentPath, new XMLSerializer().serializeToString(document));
  const file = await zip.generateAsync({
    type: 'blob',
    mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  });
  saveAs(file, `${wordTemplateTitles[type]}${reference ? ` - ${reference.replace(/[^\p{L}\p{N} ._-]/gu, '_')}` : ''}.docx`);
}

export function parseWordDraft(description) {
  const draft = JSON.parse(description);
  if (draft.version !== 1 || !Object.hasOwn(wordTemplateTitles, draft.type) ||
      !draft.edits || typeof draft.edits !== 'object' || Array.isArray(draft.edits) ||
      Object.entries(draft.edits).some(([index, value]) => !/^\d+$/.test(index) || typeof value !== 'string')) {
    throw new Error('This Word draft could not be read.');
  }
  return draft;
}
