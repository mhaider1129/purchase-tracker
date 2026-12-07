import React, { useEffect, useState } from 'react';
import { listStockRequestCatalog, updateStockRequestCatalogEntry } from '../../api/itemMaster';
import useUiTranslation from '../../utils/useUiTranslation';

const fields = [
  ['name', 'Name'], ['brand', 'Brand'], ['category', 'Category'],
  ['sub_category', 'Subcategory'], ['description', 'Description'],
];
const fieldClass = 'w-full rounded-lg border border-slate-300 bg-white p-2 text-slate-900';

export default function StockRequestCatalog() {
  const text = useUiTranslation();
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState({ q: '', page: 1 });
  const [results, setResults] = useState(null);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!open) return undefined;
    let current = true;
    setLoading(true);
    setError('');
    listStockRequestCatalog(query)
      .then(data => { if (current) setResults(data); })
      .catch(() => { if (current) { setError('load'); setResults(null); } })
      .finally(() => { if (current) setLoading(false); });
    return () => { current = false; };
  }, [open, query]);

  const changeQuery = next => {
    setSaved(false);
    setEditing(null);
    setQuery(next);
  };

  const startEdit = item => {
    setError('');
    setSaved(false);
    setEditing({
      id: item.id,
      expected_version: item.version,
      shared: item.institute_id === null,
      ...Object.fromEntries(fields.map(([key]) => [key, item[key] ?? ''])),
    });
  };

  const save = async event => {
    event.preventDefault();
    const { id, shared, ...payload } = editing;
    if (shared && !window.confirm(text('Save this change to the shared stock catalog? It will affect future Stock Requests across institutes.'))) return;
    setSaving(true);
    setError('');
    try {
      await updateStockRequestCatalogEntry(id, payload);
      setSaved(true);
      setEditing(null);
      setQuery(previous => ({ ...previous }));
    } catch (err) {
      setError(err.response?.status === 409 ? 'stale' : 'save');
    } finally {
      setSaving(false);
    }
  };

  const errors = {
    load: 'Could not load the Stock Request Catalog.',
    save: 'Could not save the stock item.',
    stale: 'This stock item changed. Cancel the edit and reload the catalog before trying again.',
  };

  return (
    <details className="rounded-xl border bg-white p-4 dark:bg-slate-900" onToggle={event => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer font-semibold">{text('Stock Request Catalog')}</summary>
      <div className="mt-4 space-y-4">
        <p className="text-sm">{text('These items appear on the Stock Request form. Use Item Hierarchy or Stock Mapping for governed identities and units of measure.')}</p>
        <form className="flex flex-wrap items-end gap-2" onSubmit={event => {
          event.preventDefault();
          changeQuery({ q: search.trim(), page: 1 });
        }}>
          <label className="min-w-56 grow text-sm">{text('Search stock items')}
            <input type="search" className={fieldClass} value={search} maxLength={200}
              onChange={event => setSearch(event.target.value)} disabled={Boolean(editing) || saving} />
          </label>
          <button type="submit" className="rounded-lg border px-4 py-2" disabled={Boolean(editing) || saving}>{text('Search')}</button>
          <button type="button" className="rounded-lg border px-4 py-2" disabled={Boolean(editing) || loading || saving}
            onClick={() => changeQuery({ ...query })}>{text('Reload stock catalog')}</button>
        </form>
        {error && <p role="alert" className="text-sm text-rose-700">{text(errors[error])}</p>}
        {saved && <p role="status" className="text-sm text-emerald-700">{text('Stock item saved.')}</p>}
        {editing && (
          <form onSubmit={save} className="grid gap-3 rounded-xl border p-4 sm:grid-cols-2">
            <h3 className="font-semibold sm:col-span-2">{text('Edit stock item {{id}}', { id: editing.id })}</h3>
            {fields.map(([key, label]) => {
              const Editor = key === 'description' ? 'textarea' : 'input';
              return <label key={key} className={key === 'description' ? 'sm:col-span-2' : ''}>{text(label)}
                <Editor className={fieldClass} value={editing[key]} required={key === 'name'}
                  maxLength={key === 'description' ? 4000 : 250} disabled={saving}
                  onChange={event => setEditing({ ...editing, [key]: event.target.value })} />
              </label>;
            })}
            <div className="flex gap-2 sm:col-span-2">
              <button type="submit" className="rounded-lg bg-blue-700 px-4 py-2 text-white disabled:opacity-50"
                disabled={saving || !editing.name.trim() || error === 'stale'}>{text('Save stock item')}</button>
              <button type="button" className="rounded-lg border px-4 py-2" disabled={saving}
                onClick={() => { setEditing(null); setError(''); }}>{text('Cancel')}</button>
            </div>
          </form>
        )}
        {loading ? <p role="status">{text('Loading...')}</p> : results?.items.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-slate-50 dark:bg-slate-800"><tr>
                {['ID', 'Name', 'Brand', 'Category', 'Subcategory', 'Unit of measure', 'Generic Item', 'Actions'].map(label =>
                  <th className="p-2 text-start" scope="col" key={label}>{text(label)}</th>)}
              </tr></thead>
              <tbody>{results.items.map(item => (
                <tr key={item.id} className="border-b">
                  <td className="p-2">{item.id}</td>
                  {[item.name, item.brand, item.category, item.sub_category, item.unit].map((value, index) =>
                    <td key={index} className="p-2">{value || '—'}</td>)}
                  <td className="p-2">{item.generic_item_id ? `#${item.generic_item_id}` : '—'}</td>
                  <td className="p-2">{item.can_edit
                    ? <button type="button" className="font-semibold text-blue-700 underline disabled:opacity-50"
                      disabled={Boolean(editing) || saving} onClick={() => startEdit(item)}>{text('Edit')}</button>
                    : <span className="text-slate-500">{item.identity_source === 'normalized' ? text('Item Hierarchy') : text('Catalog editing permission required')}</span>}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        ) : results && <p>{text('No stock catalog items found.')}</p>}
        {results && (query.page > 1 || results.has_more) && (
          <nav aria-label={text('Stock catalog pages')} className="flex flex-wrap items-center gap-2">
            <button type="button" className="rounded-lg border px-3 py-1 disabled:opacity-50"
              disabled={query.page === 1 || Boolean(editing) || loading || saving}
              onClick={() => changeQuery({ ...query, page: query.page - 1 })}>{text('Previous')}</button>
            <span>{query.page}</span>
            <button type="button" className="rounded-lg border px-3 py-1 disabled:opacity-50"
              disabled={!results.has_more || Boolean(editing) || loading || saving}
              onClick={() => changeQuery({ ...query, page: query.page + 1 })}>{text('Next')}</button>
          </nav>
        )}
      </div>
    </details>
  );
}
