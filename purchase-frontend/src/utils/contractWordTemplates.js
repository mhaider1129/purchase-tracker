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

// Paragraph positions are pinned to the private v1 masters. Table cells retain their
// original positions because these additions are applied after paragraph-level edits.
const contractSections = {
  purchasing: { term: 28, technical: 132, price: 25, payment: 55, penalties: 103, termination: 115, confidentiality: 119, disputes: 122, changes: 125 },
  leasing: { term: 30, technical: 26, price: 52, payment: 52, penalties: 89, termination: 106, confidentiality: 111, disputes: 114, changes: 114 },
};

// eslint-disable-next-line no-control-regex -- These control characters are invalid in Word XML.
const fieldText = value => value == null ? '' : String(value).trim().replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g, '');

function insertFormFields(anchor, fields) {
  if (!anchor) return;
  const document = anchor.ownerDocument;
  const element = name => document.createElementNS(word, `w:${name}`);
  const next = anchor.nextSibling;
  for (const [label, input] of fields) {
    const value = fieldText(input);
    if (!value) continue;

    const paragraph = element('p');
    const properties = element('pPr');
    properties.appendChild(element('bidi'));
    paragraph.appendChild(properties);
    const run = element('r');
    value.split(/\r\n?|\n/).forEach((line, index) => {
      if (index) run.appendChild(element('br'));
      const text = element('t');
      text.setAttributeNS(xml, 'xml:space', 'preserve');
      text.textContent = index ? line : `${label}: ${line}`;
      run.appendChild(text);
    });
    paragraph.appendChild(run);
    anchor.parentNode.insertBefore(paragraph, next);
  }
}

export function applyContractFormToWord(type, paragraphs, contract) {
  const value = key => fieldText(contract[key]);
  const supplier = value('second_party') || value('vendor');
  const reference = value('reference_number') || (contract.id ? String(contract.id) : '');
  const edit = (index, transform) => {
    if (paragraphs[index]) updateWordParagraph(paragraphs[index], transform(paragraphText(paragraphs[index])));
  };
  const replace = (index, label, text) => {
    if (text) edit(index, () => label ? `${label}: ${text}` : text);
  };
  const fields = (index, entries) => insertFormFields(paragraphs[index], entries);

  if (type === 'sla') {
    if (reference) edit(2, text => text.replace(/(لعقد )ـ+/u, (_, prefix) => prefix + reference));
    if (supplier) edit(2, text => text.replace(/(وشركة )ـ+/u, (_, prefix) => prefix + supplier));
    fields(2, [
      ['العقد المرتبط', [reference, value('title')].filter(Boolean).join(' — ')],
      ['الطرف الأول', contract.first_party],
    ]);
    fields(4, [['متطلبات مستوى الخدمة', contract.sla_requirements], ['تفاصيل مستوى الخدمة', contract.sla_details], ['تغطية الخدمة', contract.service_coverage]]);
    fields(8, [['جهة الاتصال', contract.vendor_contact_person], ['البريد الإلكتروني', contract.vendor_contact_email], ['رقم الهاتف', contract.vendor_contact_phone]]);
    fields(26, [['زمن الاستجابة', contract.sla_response_time], ['زمن الحل', contract.sla_resolution_time]]);
    fields(56, [['متطلب وقت التشغيل', contract.sla_uptime_requirement]]);
    fields(60, [['دورية الصيانة الوقائية', contract.sla_preventive_maintenance_frequency]]);
    fields(64, [['دعم الطوارئ', contract.sla_emergency_support_availability]]);
    fields(77, [['توفر قطع الغيار', contract.sla_spare_parts_availability]]);
    fields(112, [['مسار التصعيد', contract.sla_escalation_path_user]]);
    return;
  }

  const section = contractSections[type];
  if (!section) return;
  replace(0, 'رقم العقد', reference);
  replace(1, 'تاريخ', value('signing_date'));
  replace(2, '', value('title'));
  edit(4, text => {
    if (value('signing_date')) text = text.replace(/\[[\s/]+\]/, () => `[${value('signing_date')}]`);
    if (supplier) text = text.replace(/_{3,}/, () => supplier);
    if (value('first_party')) text = text.replace(/(بين كلٍّ من: )[^()]+/u, (_, prefix) => `${prefix}${value('first_party')} `);
    return text;
  });
  if (value('first_party')) edit(6, text => text.replace(/^(الطرف الأول:\s*)[^،]+/u, (_, prefix) => prefix + value('first_party')));
  replace(10, 'الطرف الثاني', supplier);
  replace(11, 'العنوان', value('vendor_address'));
  replace(12, 'البريد الإلكتروني', value('vendor_contact_email'));
  replace(13, 'رقم الهاتف', value('vendor_contact_phone'));

  fields(13, [
    ['المخول بالتوقيع', contract.authorized_signatory],
    ['جهة الاتصال لدى المجهز', contract.vendor_contact_person],
    ['الرقم الضريبي / التسجيل', contract.vendor_tax_id],
  ]);
  fields(17, [['وصف العقد', contract.description]]);
  fields(19, [['متطلبات مستوى الخدمة', contract.sla_requirements], ['تفاصيل مستوى الخدمة', contract.sla_details]]);
  fields(21, [['نطاق العقد', contract.scope_summary], ['المخرجات', contract.deliverables], ['تغطية الخدمة', contract.service_coverage], ['الاستثناءات', contract.exclusions]]);
  fields(section.technical, [['المواصفات الفنية', contract.technical_specifications]]);
  fields(section.term, [['تاريخ البدء', contract.start_date], ['تاريخ الانتهاء', contract.end_date], ['الضمان', contract.warranty_terms]]);
  fields(34, [['شروط التسليم', contract.delivery_terms], ['تفاصيل التسليم', contract.delivery_logistics_details]]);
  fields(section.price, [['قيمة العقد المسجلة', value('contract_value') && [value('contract_value'), value('currency')].filter(Boolean).join(' ')]]);
  fields(section.payment, [['شروط الدفع', contract.financial_payment_control], ['تفاصيل الدفع', contract.payment_terms_details]]);
  fields(section.penalties, [['الغرامات والحوافز', contract.penalties_incentives]]);
  fields(section.termination, [['شروط الإنهاء', contract.termination_exit_terms]]);
  fields(section.confidentiality, [['السرية والامتثال', contract.compliance_legal_terms]]);
  fields(section.disputes, [['تسوية النزاعات', contract.risk_dispute_management]]);
  fields(section.changes, [['إدارة التغييرات', contract.change_management_terms]]);
}

export async function downloadWordDraft(type, edits, reference, contract) {
  const { zip, document, paragraphs } = await loadWordTemplate(type);
  for (const [index, value] of Object.entries(edits)) {
    if (paragraphs[index]) updateWordParagraph(paragraphs[index], value);
  }
  if (contract) applyContractFormToWord(type, paragraphs, contract);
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
