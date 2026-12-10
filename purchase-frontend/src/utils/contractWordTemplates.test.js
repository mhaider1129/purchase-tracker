import { paragraphText, parseWordDraft, updateWordParagraph } from './contractWordTemplates';

const namespace = 'http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const paragraph = content => new DOMParser()
  .parseFromString(`<w:p xmlns:w="${namespace}">${content}</w:p>`, 'application/xml')
  .documentElement;

test('edits an Arabic placeholder spanning runs and keeps formatting and punctuation', () => {
  const node = paragraph(
    '<w:pPr><w:bidi/></w:pPr><w:r><w:t>شركة </w:t></w:r>' +
    '<w:r><w:rPr><w:b/></w:rPr><w:t>___</w:t></w:r>' +
    '<w:r><w:t>___.</w:t></w:r>',
  );
  updateWordParagraph(node, 'شركة مثال.');
  expect(paragraphText(node)).toBe('شركة مثال.');
  expect([...node.getElementsByTagNameNS(namespace, 't')].map(run => run.textContent))
    .toEqual(['شركة ', 'مثال', '.']);
  expect(node.getElementsByTagNameNS(namespace, 'bidi')).toHaveLength(1);
  expect(node.getElementsByTagNameNS(namespace, 'b')).toHaveLength(1);
});

test('can fill a blank table paragraph and round-trip saved draft data', () => {
  const node = paragraph('<w:pPr><w:bidi/></w:pPr>');
  updateWordParagraph(node, '24 ساعة');
  expect(paragraphText(node)).toBe('24 ساعة');
  const draft = { version: 1, type: 'sla', edits: { 7: '24 ساعة' } };
  expect(parseWordDraft(JSON.stringify(draft))).toEqual(draft);
  expect(() => parseWordDraft(JSON.stringify({ ...draft, version: 2 }))).toThrow();
});
