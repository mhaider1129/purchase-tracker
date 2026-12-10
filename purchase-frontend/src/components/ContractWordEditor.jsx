import React, { useEffect, useState } from 'react';
import { loadWordTemplate, paragraphText, wordTemplateTitles } from '../utils/contractWordTemplates';

export default function ContractWordEditor({ type, edits, onChange, disabled }) {
  const [template, setTemplate] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    let current = true;
    setTemplate(null);
    setError('');
    loadWordTemplate(type).then(({ paragraphs }) => {
      if (current) {
        setTemplate(paragraphs.map((paragraph, index) => ({
          index,
          text: paragraphText(paragraph),
          isTableCell: paragraph.parentNode.localName === 'tc',
        })).filter(({ text, isTableCell }) => text.trim() || isTableCell));
      }
    }).catch(() => { if (current) setError('Could not load the master Word template.'); });
    return () => { current = false; };
  }, [type]);

  return (
    <details className="rounded-xl border border-slate-200 p-4 dark:border-slate-700 sm:col-span-2">
      <summary className="cursor-pointer font-semibold">{wordTemplateTitles[type]}</summary>
      <p className="my-3 text-sm text-slate-600 dark:text-slate-300">
        Edit the prefilled Arabic text. The Word document retains the original tables and formatting for printing.
      </p>
      {error && <p role="alert">{error}</p>}
      {!template && !error && <p role="status">Loading template…</p>}
      {template && (
        <div className="max-h-[36rem] space-y-2 overflow-y-auto p-1" dir="rtl" lang="ar">
          {template.map(({ index, text }) => (
            <textarea
              key={index}
              aria-label={text.trim().slice(0, 100) || `Blank table cell ${index + 1}`}
              className="block w-full rounded border border-slate-300 bg-transparent px-3 py-2 text-sm dark:border-slate-600"
              maxLength={12000}
              rows={Math.max(1, Math.min(5, Math.ceil(text.length / 100)))}
              value={edits[index] ?? text}
              disabled={disabled}
              onChange={event => onChange(index, event.target.value.replace(/[\r\n]+/g, ' '), text)}
            />
          ))}
        </div>
      )}
    </details>
  );
}
