import React, { useEffect, useState } from 'react';
import api from '../api/axios';
import {
  downloadWordDraft,
  masterContractDraftTitle,
  parseWordDraft,
  wordTemplateTitles,
} from '../utils/contractWordTemplates';
import ContractWordEditor from './ContractWordEditor';

export default function ContractWordDocuments({ contract }) {
  const [documents, setDocuments] = useState(null);
  const [error, setError] = useState('');
  const url = `/contracts/${contract.id}/documents`;

  useEffect(() => {
    let current = true;
    api.get(url).then(async ({ data }) => {
      const drafts = data.filter(document =>
        document.document_type === 'draft' && document.status !== 'archived' &&
        [masterContractDraftTitle, wordTemplateTitles.sla].includes(document.title),
      );
      const details = await Promise.all(drafts.map(({ id }) => api.get(`${url}/${id}`)));
      if (current) setDocuments(details.map(({ data: document }) => ({
        ...document,
        draft: parseWordDraft(document.description),
      })));
    }).catch(() => { if (current) setError('Could not load the linked Word drafts.'); });
    return () => { current = false; };
  }, [url]);

  if (error) return <p role="alert">{error}</p>;
  if (!documents) return <p role="status">Loading Word drafts…</p>;

  const mainDraft = documents.find(document => document.title === masterContractDraftTitle);
  const sla = documents.find(document => document.title === wordTemplateTitles.sla);
  const hasMaster = ['purchasing', 'leasing'].includes(contract.contract_type);
  const readOnly = contract.status === 'archived';
  return (
    <section className="space-y-3" aria-label="Word drafts">
      <p className="text-sm">Download the Word file and open it in Word to print or save as PDF.</p>
      {(mainDraft || (hasMaster && !readOnly)) && (
        <LinkedWordDraft url={url} document={mainDraft} type={mainDraft?.draft.type || contract.contract_type}
          title={masterContractDraftTitle} reference={contract.reference_number || String(contract.id)} readOnly={readOnly} />
      )}
      {(sla || !readOnly) && (
        <LinkedWordDraft url={url} document={sla} type="sla" title={wordTemplateTitles.sla}
          reference={contract.reference_number || String(contract.id)} readOnly={readOnly} />
      )}
    </section>
  );
}

function LinkedWordDraft({ url, document, type, title, reference, readOnly }) {
  const [id, setId] = useState(document?.id);
  const [edits, setEdits] = useState(document?.draft.edits || {});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [savedEdits, setSavedEdits] = useState(edits);

  const save = async () => {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const description = JSON.stringify({ version: 1, type, edits });
      if (id) {
        await api.patch(`${url}/${id}`, { description });
      } else {
        const { data } = await api.post(url, { document_type: 'draft', title, description, status: 'active' });
        setId(data.id);
      }
      setSavedEdits(edits);
      setMessage('Draft saved.');
    } catch (err) {
      setError(err?.response?.data?.message || 'Could not save the Word draft.');
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    setBusy(true);
    setError('');
    try {
      await downloadWordDraft(type, savedEdits, reference);
    } catch {
      setError('Could not prepare the Word document.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-2">
      <ContractWordEditor type={type} edits={edits} disabled={busy || readOnly} onChange={(index, value, original) => {
        setMessage('');
        setEdits(previous => {
          const next = { ...previous };
          if (value === original) delete next[index];
          else next[index] = value;
          return next;
        });
      }} />
      <div className="flex flex-wrap items-center gap-2">
        {!readOnly && (
          <button type="button" className="rounded bg-blue-700 px-3 py-2 text-sm text-white disabled:opacity-60"
            disabled={busy || (id && edits === savedEdits)} onClick={save}>
            {id ? (type === 'sla' ? 'Save SLA changes' : 'Save contract draft changes') : (type === 'sla' ? 'Create linked SLA' : 'Save contract draft')}
          </button>
        )}
        {id && (
          <button type="button" className="rounded border border-slate-300 px-3 py-2 text-sm"
            disabled={busy || edits !== savedEdits} onClick={download}>
            {type === 'sla' ? 'Download SLA for printing' : 'Download contract for printing'}
          </button>
        )}
        {message && <span role="status" className="text-sm">{message}</span>}
        {error && <span role="alert" className="text-sm text-red-700">{error}</span>}
      </div>
    </div>
  );
}
