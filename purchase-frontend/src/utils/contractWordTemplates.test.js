import { applyContractFormToWord, paragraphText, parseWordDraft, updateWordParagraph } from './contractWordTemplates';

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

test.each([
  ['purchasing', { technical: 132, penalties: 103, termination: 115 }],
  ['leasing', { technical: 26, penalties: 89, termination: 106 }],
])('maps saved form values to the %s master while retaining its clauses', (type, index) => {
  const paragraphs = wordBody(201);
  const contract = {
    id: 55, title: 'Supply Agreement', reference_number: 'P-55', first_party: 'Hospital',
    second_party: 'Supplier', vendor: 'Fallback vendor', signing_date: '2026-12-10',
    vendor_email: 'Unused', vendor_contact_email: 'vendor@example.com',
    scope_summary: 'First line\nSecond line', technical_specifications: 'Specification',
    penalties_incentives: 'Penalty', termination_exit_terms: 'Exit terms',
  };
  updateWordParagraph(paragraphs[4], 'العقد بتاريخ [ / / ] وشركة ______');
  updateWordParagraph(paragraphs[6], 'الطرف الأول: الاسم الأصلي، ويمثلها المدير.');
  applyContractFormToWord(type, paragraphs, contract);

  expect(paragraphText(paragraphs[0])).toContain('P-55');
  expect(paragraphText(paragraphs[2])).toBe('Supply Agreement');
  expect(paragraphText(paragraphs[4])).toContain('2026-12-10');
  expect(paragraphText(paragraphs[6])).toBe('الطرف الأول: Hospital، ويمثلها المدير.');
  expect(paragraphText(paragraphs[10])).toContain('Supplier');
  expect(paragraphText(paragraphs[12])).toContain('vendor@example.com');
  expect(paragraphText(paragraphs[21])).toBe('Master clause 21');
  expect(paragraphText(paragraphs[21].nextSibling)).toContain('First line');
  expect(paragraphs[21].nextSibling.getElementsByTagNameNS(namespace, 'br')).toHaveLength(1);
  expect(paragraphText(paragraphs[index.technical].nextSibling)).toContain('Specification');
  expect(paragraphText(paragraphs[index.penalties].nextSibling)).toContain('Penalty');
  expect(paragraphText(paragraphs[index.termination].nextSibling)).toContain('Exit terms');
});

test('fills the linked SLA with the parent reference and saved service targets', () => {
  const paragraphs = wordBody(140);
  updateWordParagraph(paragraphs[2], 'وشركة ـــــ وتعد جزءاً مكملاً لعقد ـــــ.');
  applyContractFormToWord('sla', paragraphs, {
    reference_number: 'L-52', vendor: 'Vendor', sla_response_time: '30 min',
  });
  expect(paragraphText(paragraphs[2])).toBe('وشركة Vendor وتعد جزءاً مكملاً لعقد L-52.');
  expect(paragraphText(paragraphs[26].nextSibling)).toContain('30 min');
});

function wordBody(size) {
  const body = new DOMParser().parseFromString(
    `<w:body xmlns:w="${namespace}">${Array.from({ length: size }, (_, i) =>
      `<w:p><w:r><w:t>Master clause ${i}</w:t></w:r></w:p>`).join('')}</w:body>`,
    'application/xml',
  );
  return [...body.getElementsByTagNameNS(namespace, 'p')];
}
