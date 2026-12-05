import BulkItemStatusDialog, { workspaceItemId } from '../components/requests/BulkItemStatusDialog';
import ProcurementCompletionPanel from '../components/ProcurementCompletionPanel';
import { workflowLabel } from '../utils/workflowTranslation';
import useUiTranslation from "../utils/useUiTranslation";
import RequestApprovalsReview from "../components/requests/RequestApprovalsReview";
import RequestItemsFocus from "../components/requests/RequestItemsFocus";
import { matchesSearchTokens } from "../utils/search";
import RequestOverviewReview from "../components/requests/RequestOverviewReview";
import RequestTimeline from '../components/requests/RequestTimeline';
import ScmRequestIntervention from '../components/ScmRequestIntervention';
import WorkspaceTableScroll from '../components/workspaces/WorkspaceTableScroll';
import RequestActionContext from '../components/workspaces/RequestActionContext';
import './OperationalWorkspaces.css';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import api from '../api/axios';
import ItemIdentityResolutionDialog from '../components/requests/ItemIdentityResolutionDialog';
import AiAssistantDrawer from '../components/ai/AiAssistantDrawer';
import RequestAiButton from '../components/ai/RequestAiButton';

const tabs = ['Overview', 'Items', 'Approvals', 'Procurement', 'Timeline', 'Documents', 'Linked Records', 'Communication', 'Audit'];
const documentLabels = { request: 'Request', item: 'Item', rfq: 'Request for quotation', quotation: 'Quotation', po: 'Purchase order', grn: 'Goods receipt', invoice: 'Invoice', inspection: 'Inspection', contract: 'Contract' };
const noteTypes = ['internal_note', 'department_follow_up', 'supplier_follow_up', 'clarification', 'finance_note', 'warehouse_note'];
const EMPTY_ARRAY = [];
const EMPTY_OBJECT = {};

export const isRejectedItem = (item) => String(item?.approval_status || '').trim().toLowerCase() === 'rejected';
export const getWorkspaceItemStatus = (item) => isRejectedItem(item) ? 'Rejected' : (item?.procurement_status || 'Pending');
export const needsItemIdentity = (item) => !isRejectedItem(item) && !item.generic_item_id && !['service', 'approved_free_text_exception'].includes(item.request_mode);
export const hasRemainingItemQuantity = (item) => !isRejectedItem(item) && !['not_procured', 'canceled', 'cancelled'].includes(String(item.procurement_status || '').trim().toLowerCase()) && Number(item.remaining_quantity) > 0;
export const filterWorkspaceItems = (items, query = '', status = 'all', focus = 'all') => {
  return items.filter((item) => {
    const itemStatus = String(getWorkspaceItemStatus(item)).trim().toLowerCase();
    const matchesStatus = status === 'all' || itemStatus === status;
    const matchesQuery = matchesSearchTokens(query, [
      item.item_name,
      item.brand,
      item.category,
      item.specs,
      item.intended_use,
      item.supplier_name,
      item.item_id || item.id,
      item.generic_item_id,
    ]);
    const matchesFocus = focus === 'remaining' ? hasRemainingItemQuantity(item) : focus === 'identity' ? needsItemIdentity(item) : true;
    return matchesStatus && matchesQuery && matchesFocus;
  });
};

const stockProcurementMessages = {
  requester_mismatch: 'This permission covers Stock requests submitted by your account.',
  stock_only: 'This permission allows procurement updates on Stock requests.',
  permission_required: 'Ask your administrator to grant Update procurement on own stock requests.',
  institute_mismatch: 'Your account and this Stock request must belong to the same institute.',
  approval_pending: 'Procurement registration opens after all request approvals are complete.',
  status_ineligible: 'Procurement registration is unavailable at the current request status.',
};

const itemColumns = [
  { key: 'item_name', label: 'Item' },
  { key: 'specs', label: 'Specs' },
  { key: 'intended_use', label: 'Intended use' },
  { key: 'unit_of_measure', label: 'Unit of measure' },
  { key: 'requested_quantity', label: 'Requested', numeric: true },
  { key: 'purchased_quantity', label: 'Purchased', numeric: true },
  { key: 'remaining_quantity', label: 'Remaining', numeric: true },
  { key: 'status', label: 'Status', value: getWorkspaceItemStatus },
  { key: 'supplier_name', label: 'Supplier' },
  { key: 'unit_cost', label: 'Latest unit cost', numeric: true },
];

const readColumn = (item, column) => column.value ? column.value(item) : item[column.key];
const numericValue = value => String(value ?? '').trim() && Number.isFinite(Number(value)) ? Number(value) : null;

const sortItemRows = (rows, sort, uiText) => {
  if (!sort) return rows;
  const column = itemColumns.find(({ key }) => key === sort.key);
  const valueForSort = item => {
    const value = readColumn(item, column);
    if (column.numeric) return numericValue(value);
    if (!String(value ?? '').trim()) return null;
    return ['status', 'unit_of_measure'].includes(column.key)
      ? uiText(workflowLabel(value))
      : String(value);
  };
  return [...rows].sort((first, second) => {
    const left = valueForSort(first);
    const right = valueForSort(second);
    if (left === null || right === null) return Number(left === null) - Number(right === null);
    const comparison = column.numeric ? left - right : left.localeCompare(right, undefined, { sensitivity: 'base', numeric: true });
    return sort.direction === 'ascending' ? comparison : -comparison;
  });
};

export const summarizeWorkspaceItems = (items = [], approvals = [], attachments = []) => {
  const eligible = items.filter((item) => !isRejectedItem(item));
  const fullyProcured = eligible.filter((item) => Number(item.requested_quantity) > 0 && Number(item.purchased_quantity || 0) >= Number(item.requested_quantity)).length;
  const partiallyProcured = eligible.filter((item) => Number(item.purchased_quantity) > 0 && Number(item.purchased_quantity) < Number(item.requested_quantity)).length;
  const remainingQuantity = eligible.reduce((sum, item) => sum + Math.max(0, Number(item.remaining_quantity) || 0), 0);
  const pendingApprovals = approvals.filter((approval) => String(approval.status || '').trim().toLowerCase() === 'pending').length;
  return { totalItems: items.length, fullyProcured, partiallyProcured, remainingQuantity, pendingApprovals, attachmentsCount: attachments.length };
};

const statusClasses = {
  approved: 'bg-emerald-100 text-emerald-800',
  completed: 'bg-emerald-100 text-emerald-800',
  purchased: 'bg-emerald-100 text-emerald-800',
  pending: 'bg-amber-100 text-amber-800',
  submitted: 'bg-blue-100 text-blue-800',
  assigned: 'bg-indigo-100 text-indigo-800',
  rejected: 'bg-rose-100 text-rose-800',
  partially_procured: 'bg-purple-100 text-purple-800',
  'partially procured': 'bg-purple-100 text-purple-800',
};

const formatDateTime = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString();
};

const formatDate = (value) => {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleDateString();
};

const formatMoney = (value) => {
  if (value === null || value === undefined || value === '') return '—';
  return Number(value).toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
};

const StatusBadge = ({ children }) => {
  const uiText = useUiTranslation();
  const text = children || 'Unknown';
  const key = String(text).trim().toLowerCase();
  return <span className={`rounded-full px-3 py-1 text-xs font-semibold ${statusClasses[key] || 'bg-slate-100 text-slate-700'}`}>{uiText(workflowLabel(text))}</span>;
};

const Card = ({ title, value, helper }) => (
  <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
    <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{title}</p>
    <p className="mt-2 text-2xl font-bold text-slate-900">{value}</p>
    {helper ? <p className="mt-1 text-xs text-slate-500">{helper}</p> : null}
  </div>
);

const EmptyState = ({ children = 'No records available.' }) => { const uiText = useUiTranslation(); return (
  <div className="rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center text-sm text-slate-500">{children === 'No records available.' ? uiText(children) : children}</div>
); };

const ModalShell = ({ title, children, onClose }) => { const uiText = useUiTranslation(); return (
  <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
    <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
      <div className="mb-4 flex items-center justify-between gap-4">
        <h2 className="text-xl font-bold text-slate-900">{title}</h2>
        <button type="button" aria-label={uiText("Close {{title}}", { title })} onClick={onClose} className="rounded-full px-3 py-1 text-slate-500 hover:bg-slate-100">✕</button>
      </div>
      {children}
    </div>
  </div>
); };

const RequestDetailWorkspace = () => {
  const uiText = useUiTranslation();
  const { requestId } = useParams();
  const navigate = useNavigate();
  const [resolutionItem, setResolutionItem] = useState(null);
  const [procurementError, setProcurementError] = useState('');
  const [aiDrawerOpen, setAiDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState('Overview');
  const [workspace, setWorkspace] = useState(null);
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [procurementModalOpen, setProcurementModalOpen] = useState(false);
  const [historyItem, setHistoryItem] = useState(null);
  const [noteModalOpen, setNoteModalOpen] = useState(false);
  const [noteTarget, setNoteTarget] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [procurementForm, setProcurementForm] = useState({ item_id: '', procurement_quantity: '', procurement_unit_of_measure: '', units_per_package: '1', unit_cost: '', supplier_id: '', procurement_date: new Date().toISOString().slice(0, 10), procurement_note: '' });
  const [procurementItemSearch, setProcurementItemSearch] = useState('');
  const [noteForm, setNoteForm] = useState({ note_type: 'internal_note', note: '' });
  const [itemStatusModalOpen, setItemStatusModalOpen] = useState(false);
  const [itemStatusTarget, setItemStatusTarget] = useState(null);
  const [itemStatusForm, setItemStatusForm] = useState({ procurement_status: 'not_procured', procurement_comment: '' });
  const [itemSort, setItemSort] = useState(null);
  const [columnFilters, setColumnFilters] = useState({});
  const [itemQuery, setItemQuery] = useState('');
  const [itemStatusFilter, setItemStatusFilter] = useState('all');
  const [itemFocus, setItemFocus] = useState('all');
  const [selectedItemIds, setSelectedItemIds] = useState([]);
  const [bulkStatus, setBulkStatus] = useState(null);
  useEffect(() => { setSelectedItemIds([]); }, [requestId, itemQuery, itemStatusFilter, itemFocus, columnFilters]);
  useEffect(() => { setBulkStatus(null); }, [requestId]);

  const fetchWorkspace = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true); else setLoading(true);
    setError('');
    try {
      const response = await api.get(`/requests/${requestId}/full-details`);
      setWorkspace(response.data);
    } catch (err) {
      setBulkStatus(null);
      setError(err.response?.data?.error || err.response?.data?.message || uiText("Failed to load request workspace."));
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [requestId, uiText]);

  useEffect(() => {
    fetchWorkspace(false);
  }, [fetchWorkspace]);

  useEffect(() => {
    api.get('/suppliers').then((res) => setSuppliers(Array.isArray(res.data) ? res.data : res.data?.suppliers || [])).catch(() => setSuppliers([]));
  }, []);

  const request = workspace?.request || EMPTY_OBJECT;
  const priority = workspace?.procurement_priority || workspace?.priority_profile || null;
  const items = workspace?.items || EMPTY_ARRAY;
  const approvals = workspace?.approvals || EMPTY_ARRAY;
  const procurementEvents = workspace?.procurement_events || EMPTY_ARRAY;
  const linkedRecords = workspace?.linked_records || EMPTY_OBJECT;
  const attachments = workspace?.attachments || EMPTY_ARRAY;
  const notes = workspace?.communication_notes || EMPTY_ARRAY;
  const auditLogs = workspace?.audit_logs || EMPTY_ARRAY;
  const timeline = workspace?.timeline || EMPTY_ARRAY;
  const actions = new Set(workspace?.available_actions || EMPTY_ARRAY);
  const procurableItems = useMemo(() => items.filter((item) => !isRejectedItem(item)), [items]);
  const displayedItems = useMemo(() => {
    const filtered = filterWorkspaceItems(items, itemQuery, itemStatusFilter, itemFocus).filter(item =>
      itemColumns.every(column => {
        const query = columnFilters[column.key]?.trim();
        if (!query) return true;
        const value = readColumn(item, column);
        if (column.numeric) return numericValue(value) === Number(query);
        if (column.key === 'unit_of_measure') return matchesSearchTokens(query, [value, uiText(workflowLabel(value))]);
        return matchesSearchTokens(query, value);
      })
    );
    return sortItemRows(filtered, itemSort, uiText);
  }, [items, itemQuery, itemStatusFilter, itemFocus, columnFilters, itemSort, uiText]);

  const changeSort = key => setItemSort(current => {
    if (current?.key !== key) return { key, direction: 'ascending' };
    return current.direction === 'ascending' ? { key, direction: 'descending' } : null;
  });
  const statusOptions = useMemo(() => [...new Set(items.map(item => String(getWorkspaceItemStatus(item)).trim().toLowerCase()))].sort(), [items]);

  const canBulkUpdate = actions.has('mark_item_unable_to_procure');
  const stockProcurementMessage = stockProcurementMessages[workspace?.own_stock_procurement_block];
  const selectableItems = displayedItems.filter(item => !isRejectedItem(item) && workspaceItemId(item));
  const selectedItems = selectableItems.filter(item => selectedItemIds.includes(workspaceItemId(item)));
  const allVisibleSelected = selectableItems.length > 0 && selectedItems.length === selectableItems.length;
  const toggleItemSelection = (item, checked) => setSelectedItemIds(previous => checked
    ? [...new Set([...previous, workspaceItemId(item)])]
    : previous.filter(id => id !== workspaceItemId(item)));

  const summary = useMemo(
    () => summarizeWorkspaceItems(items, approvals, attachments),
    [items, approvals, attachments],
  );

  const procurementProgress = useMemo(() => {
    const requested = procurableItems.reduce((sum, item) => sum + Number(item.requested_quantity || 0), 0);
    const purchased = procurableItems.reduce((sum, item) => sum + Math.min(Number(item.purchased_quantity || 0), Number(item.requested_quantity || 0)), 0);
    return requested > 0 ? Math.min(100, Math.round((purchased / requested) * 100)) : 0;
  }, [procurableItems]);

  const tabCounts = {
    Items: items.length,
    Approvals: approvals.length,
    Timeline: timeline.length,
    Documents: attachments.length,
    Communication: notes.length,
    Audit: auditLogs.length,
  };

  const groupedProcurementEvents = useMemo(() => procurementEvents.reduce((acc, event) => {
    const key = event.requested_item_id || 'unknown';
    acc[key] = acc[key] || { item_name: event.item_name || 'Unknown item', events: [] };
    acc[key].events.push(event);
    return acc;
  }, {}), [procurementEvents]);

  const groupedAttachments = useMemo(() => attachments.reduce((acc, attachment) => {
    const key = attachment.source_type || 'request';
    acc[key] = acc[key] || [];
    acc[key].push(attachment);
    return acc;
  }, {}), [attachments]);

  const openProcurementModal = (item) => {
    if (!item || isRejectedItem(item)) return;
    setProcurementItemSearch('');
    setProcurementForm((prev) => ({ ...prev, item_id: item?.item_id || item?.id || '', procurement_quantity: '', procurement_unit_of_measure: item?.unit_of_measure || '', units_per_package: '1', unit_cost: '', supplier_id: item?.supplier_id || '', procurement_note: '' }));
    setProcurementError('');
    setProcurementModalOpen(true);
  };

  const filteredProcurementItems = useMemo(() => {
    const query = procurementItemSearch.trim().toLowerCase();
    if (!query) return procurableItems;

    return procurableItems.filter((item) => [
      item.item_name,
      item.brand,
      item.category,
      item.specs,
      item.intended_use,
      item.supplier_name,
    ].some((value) => String(value || '').toLowerCase().includes(query)));
  }, [procurableItems, procurementItemSearch]);

  const selectedProcurementItem = items.find((item) => String(item.item_id || item.id) === String(procurementForm.item_id));

  const dispositionClosure=workspace?.completion?.final_disposition_closure;
  const completionReadiness = useMemo(() => ({
    canComplete: workspace?.completion?.can_complete === true,
    incompleteItems: (workspace?.completion?.items || []).filter(line => line.eligible && !line.fulfillment_complete),
  }), [workspace?.completion]);

  const completionBlockedReason = !workspace?.completion
    ? "Verified completion information is unavailable. Refresh the workspace."
    : workspace.completion.terminal || String(workspace.request?.request_status || workspace.request?.status || '').trim().toLowerCase() === 'closed'
      ? "This request is cancelled, rejected or closed. Completion is unavailable."
      : !workspace.completion.approved_demand
        ? "Required approvals must be completed before request completion."
        : Number(workspace.completion.legacy_inspection_pending_count || 0) > 0
          ? "A pending technical inspection must be resolved before request completion."
          : workspace.completion.evidence_gap
            ? "Completion evidence is inconsistent or incomplete and requires review."
            : dispositionClosure?.code==='GOVERNED_FULFILLMENT_REQUIRED'
              ? 'This request has governed sourcing or fulfillment records. Use its existing receipt, issue and completion workflow.'
              : dispositionClosure?.code==='ITEM_DECISIONS_NOT_FINAL'
                ? 'One or more item decisions are not final. Review pending and partial items before closing procurement.'
                : "Fully purchasing the items does not complete delivery. Record accepted receipt or verified warehouse issue before completing this request.";

  useEffect(() => {
    if (!procurementModalOpen || filteredProcurementItems.length === 0) return;

    const selectedItemStillVisible = filteredProcurementItems.some((item) => String(item.item_id || item.id) === String(procurementForm.item_id));
    if (!selectedItemStillVisible) {
      const firstItem = filteredProcurementItems[0];
      setProcurementForm((prev) => ({ ...prev, item_id: firstItem.item_id || firstItem.id }));
    }
  }, [filteredProcurementItems, procurementForm.item_id, procurementModalOpen]);

  const submitProcurementEvent = async (event) => {
    event.preventDefault();
    if (!selectedProcurementItem) return;
    if (String(procurementForm.unit_cost).trim() === '' || !Number.isFinite(Number(procurementForm.unit_cost)) || Number(procurementForm.unit_cost) < 0) { setError('Unit cost is required and must be zero or above.'); return; }
    setSubmitting(true);
    try {
      const response = await api.post(`/requests/${requestId}/items/${selectedProcurementItem.item_id || selectedProcurementItem.id}/procurement-events`, {
        procurement_quantity: Number(procurementForm.procurement_quantity),
        procurement_unit_of_measure: procurementForm.procurement_unit_of_measure || selectedProcurementItem.unit_of_measure || null,
        units_per_package: Number(procurementForm.units_per_package),
        unit_cost: procurementForm.unit_cost === '' ? null : Number(procurementForm.unit_cost),
        supplier_id: procurementForm.supplier_id || null,
        procurement_date: procurementForm.procurement_date,
        procurement_note: procurementForm.procurement_note,
      });
      setProcurementModalOpen(false);
      await fetchWorkspace(true);
      setActiveTab('Procurement');
      if (response.data?.requires_scm_approval) alert(response.data.message);
    } catch (err) {
      setProcurementError(err.response?.data?.error || err.response?.data?.message || uiText("Failed to save procurement entry."));
    } finally {
      setSubmitting(false);
    }
  };

  const decideOverage = async (eventId, decision) => {
    if (!window.confirm(uiText(decision === 'approved' ? "Approve this over-quantity procurement entry?" : "Reject this over-quantity procurement entry?"))) return;
    setSubmitting(true);
    try {
      await api.patch(`/requests/${requestId}/procurement-events/${eventId}/overage-decision`, { decision });
      await fetchWorkspace(true);
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || uiText(decision === 'approved' ? "Failed to approve over-quantity entry." : "Failed to reject over-quantity entry."));
    } finally {
      setSubmitting(false);
    }
  };

  const submitItemStatus = async (event) => {
    event.preventDefault();
    if (!itemStatusTarget) return;
    setSubmitting(true);
    try {
      await api.put(`/requested-items/${itemStatusTarget.item_id || itemStatusTarget.id}/procurement-status`, {
        procurement_status: itemStatusForm.procurement_status,
        procurement_comment: itemStatusForm.procurement_comment,
      });
      setItemStatusModalOpen(false);
      setItemStatusTarget(null);
      setItemStatusForm({ procurement_status: 'not_procured', procurement_comment: '' });
      await fetchWorkspace(true);
      setActiveTab('Items');
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || uiText("Failed to update item status."));
    } finally {
      setSubmitting(false);
    }
  };

  const acknowledgeReceipt = async (line) => {
    if (!window.confirm(uiText('Confirm that you physically received the currently accepted or warehouse-issued quantity for this item?'))) return;
    setSubmitting(true);
    try { await api.patch(`/requests/${requestId}/mark-received`, { item_id: line.requested_item_id }); await fetchWorkspace(true); }
    catch (err) { alert(err.response?.data?.message || uiText('Failed to confirm physical receipt.')); }
    finally { setSubmitting(false); }
  };

  const closeFinalDispositions = async () => {
    if(!dispositionClosure?.can_close || submitting) return;
    const summary=dispositionClosure.items.map(item => `${item.item_name}: ${uiText(workflowLabel(item.procurement_status))}; ${item.purchased_quantity}/${item.quantity} ${item.unit_of_measure || ''}`).join('\n');
    const reason=window.prompt(`${uiText('Close this request with exceptions? This does not confirm delivery or settle financial obligations. Review the final decisions and enter a reason (10 to 2000 characters).')}\n\n${summary}`);
    if(reason===null) return;
    if(reason.trim().length<10 || reason.trim().length>2000){alert(uiText('A closure reason of 10 to 2000 characters is required.'));return;}
    setSubmitting(true);
    try {
      await api.patch(`/requests/${requestId}/mark-completed`,{resolution:'final_dispositions',reason:reason.trim(),snapshot:dispositionClosure.snapshot});
      await fetchWorkspace(true);
      setActiveTab('Overview');
    } catch(err) {alert(err.response?.data?.message || uiText('Closure failed. Refresh and review the current item decisions.'));}
    finally {setSubmitting(false);}
  };

  const markRequestCompleted = async () => {
    if (!completionReadiness.canComplete) {
      alert(uiText("Verified fulfillment evidence is required before completion"));
      return;
    }

    if (!window.confirm(uiText("Mark this request as completed using its verified fulfillment evidence?"))) return;

    setSubmitting(true);
    try {
      await api.patch(`/requests/${requestId}/mark-completed`);
      await fetchWorkspace(true);
      setActiveTab('Overview');
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || 'Failed to mark request as completed.');
    } finally {
      setSubmitting(false);
    }
  };

  const openItemStatusModal = (item, defaultStatus = 'not_procured') => {
    setItemStatusTarget(item);
    setItemStatusForm({
      procurement_status: defaultStatus,
      procurement_comment: item.latest_note || '',
    });
    setItemStatusModalOpen(true);
  };

  const submitNote = async (event) => {
    event.preventDefault();
    setSubmitting(true);
    try {
      const noteText = noteTarget ? `[${noteTarget.item_name}] ${noteForm.note}` : noteForm.note;
      await api.post(`/requests/${requestId}/notes`, { note_type: noteForm.note_type, note: noteText });
      setNoteModalOpen(false);
      setNoteTarget(null);
      setNoteForm({ note_type: 'internal_note', note: '' });
      await fetchWorkspace(true);
      setActiveTab('Communication');
    } catch (err) {
      alert(err.response?.data?.error || err.response?.data?.message || uiText("Failed to add note."));
    } finally {
      setSubmitting(false);
    }
  };


  const printWorkspace = () => window.print();

  if (loading) {
    return <div className="min-h-screen bg-slate-50 p-6"><div className="mx-auto max-w-7xl animate-pulse rounded-2xl bg-white p-8 text-slate-500 shadow">{uiText("Loading request workspace…")}</div></div>;
  }

  if (error) {
    return (
      <div className="min-h-screen bg-slate-50 p-6">
        <div className="mx-auto max-w-3xl rounded-2xl border border-rose-200 bg-white p-8 text-center shadow">
          <h1 className="text-2xl font-bold text-rose-700">{uiText("Unable to open request")}</h1>
          <p className="mt-3 text-slate-600">{error}</p>
          <div className="mt-6 flex justify-center gap-3">
            <button onClick={() => navigate(-1)} className="rounded-lg border px-4 py-2">{uiText("Go back")}</button>
            <button onClick={() => fetchWorkspace(false)} className="rounded-lg bg-blue-600 px-4 py-2 text-white">{uiText("Retry")}</button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="operational-workspace operational-request-detail min-h-screen bg-slate-50 pb-10 print:bg-white">
      <div className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 shadow-sm backdrop-blur print:static">
        <div className="mx-auto max-w-7xl px-4 py-4 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => navigate(-1)} className="text-sm text-slate-500 hover:text-slate-900 print:hidden">{uiText("← Back")}</button>
                <h1 className="text-2xl font-black text-slate-900">{uiText("Request #{{id}}", { id: request.request_number || request.request_id })}</h1>
                <StatusBadge>{request.request_status}</StatusBadge>
                <StatusBadge>{request.approval_status}</StatusBadge>
                <StatusBadge>{request.procurement_status}</StatusBadge>
                {request.emergency_flag ? <span className="rounded-full bg-red-100 px-3 py-1 text-xs font-bold text-red-700">{uiText("Emergency")}</span> : null}
                {request.priority ? <span className="rounded-full bg-amber-100 px-3 py-1 text-xs font-bold text-amber-700">{uiText(workflowLabel(request.priority))}</span> : null}
              </div>
              <div className="mt-2 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-600">
                <span>{request.department_name || uiText("No department")}{request.section_name ? ` / ${request.section_name}` : ''}</span>
                <span>{uiText("Requester:")}{" "}{request.requester_name || '—'}</span>
                <span>{uiText("Created:")}{" "}{formatDate(request.created_at)}</span>
                <span>{uiText("Assigned:")}{" "}{request.assigned_to_name || uiText("Unassigned")}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 print:hidden">
              <RequestAiButton onClick={() => setAiDrawerOpen(true)} />
              <ScmRequestIntervention requestId={requestId} allowed={actions.has('scm_reject_request')} onRejected={() => fetchWorkspace(true)} />
              {actions.has('register_procurement_entry') && procurableItems.length > 0 ? <button onClick={() => openProcurementModal(procurableItems[0])} className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white hover:bg-purple-700">{uiText("Register Procurement")}</button> : null}
              {actions.has('create_po') ? <Link to={`/requests/${requestId}/procure-to-pay/purchase-orders`} title={uiText("Create a governed purchase order from approved supplier awards")} className="rounded-lg bg-amber-600 px-4 py-2 text-sm font-semibold text-white hover:bg-amber-700">{uiText("Create Purchase Order")}</Link> : null}
              <Link to={`/device-demos?request=${requestId}`} className="rounded-lg border border-indigo-200 px-4 py-2 text-sm font-semibold text-indigo-700">{uiText("Device demos")}</Link>
              {actions.has('add_note') ? <button onClick={() => setNoteModalOpen(true)} className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-white hover:bg-slate-800">{uiText("Add Note")}</button> : null}
              {dispositionClosure?.can_close && !completionReadiness.canComplete ? <button onClick={closeFinalDispositions} disabled={submitting} className="rounded-lg bg-amber-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{uiText('Close with exceptions')}</button> : actions.has('mark_request_completed') ? <button onClick={markRequestCompleted} disabled={submitting || !completionReadiness.canComplete} aria-describedby={!completionReadiness.canComplete ? "request-completion-blocker" : undefined} title={completionReadiness.canComplete ? uiText("Complete this request") : uiText(completionBlockedReason)} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${completionReadiness.canComplete ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-slate-300 cursor-not-allowed'}`}>{uiText("Mark Completed")}</button> : null}
              {actions.has('export_pdf') ? <button onClick={printWorkspace} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold hover:bg-slate-100">{uiText("Print / PDF")}</button> : null}
              <button onClick={() => fetchWorkspace(true)} disabled={refreshing} className="rounded-lg border border-blue-200 px-4 py-2 text-sm font-semibold text-blue-700 hover:bg-blue-50 disabled:opacity-50">{refreshing ? uiText("Refreshing…") : uiText("Refresh")}</button>
            </div>
          </div>
          <div role="tablist" aria-label={uiText("Request workspace sections")} className="mt-4 flex gap-2 overflow-x-auto print:hidden">
            {tabs.map((tab) => <button key={tab} role="tab" aria-selected={activeTab === tab} onClick={() => setActiveTab(tab)} className={`whitespace-nowrap rounded-full px-4 py-2 text-sm font-semibold ${activeTab === tab ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700 hover:bg-slate-200'}`}>{uiText(tab)}{tabCounts[tab] !== undefined ? <span className={`ml-2 rounded-full px-2 py-0.5 text-xs ${activeTab === tab ? 'bg-white/20' : 'bg-white'}`}>{tabCounts[tab]}</span> : null}</button>)}
          </div>
        </div>
      </div>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
        <RequestActionContext request={request} />
        {dispositionClosure?.can_close && !completionReadiness.canComplete ? <p role="status" className="my-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{uiText('Final item decisions are recorded. You may close this legacy request with exceptions; outstanding or unverified fulfillment will be preserved.')}</p> : actions.has('mark_request_completed') && !completionReadiness.canComplete ? <p id="request-completion-blocker" role="status" className="my-3 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">{uiText(completionBlockedReason)}</p> : null}
        <ProcurementCompletionPanel key={requestId} collapsible completion={workspace?.completion} onAcknowledge={actions.has('acknowledge_verified_receipt') ? acknowledgeReceipt : undefined} submitting={submitting} />
        {activeTab === 'Overview' && (
          <div className="space-y-6">
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-6">
              <Card title={uiText("Total items")} value={summary.totalItems} />
              <Card title={uiText("Fully procured")} value={summary.fullyProcured} />
              <Card title={uiText("Partially procured")} value={summary.partiallyProcured} />
              <Card title={uiText("Remaining qty")} value={summary.remainingQuantity} />
              <Card title={uiText("Pending approvals")} value={summary.pendingApprovals} />
              <Card title={uiText("Attachments")} value={summary.attachmentsCount} />
            </div>
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm" aria-labelledby="procurement-progress-heading">
              <div className="flex flex-wrap items-end justify-between gap-2">
                <div><h2 id="procurement-progress-heading" className="font-bold text-slate-900">{uiText("Procurement progress")}</h2><p className="mt-1 text-sm text-slate-500">{uiText("Based on purchased quantity across approved request items.")}</p></div>
                <p className="text-2xl font-black text-blue-700">{procurementProgress}%</p>
              </div>
              <div className="mt-4 h-3 overflow-hidden rounded-full bg-slate-100" role="progressbar" aria-label={uiText("Procurement progress")} aria-valuemin="0" aria-valuemax="100" aria-valuenow={procurementProgress}><div className="h-full rounded-full bg-gradient-to-r from-blue-600 to-emerald-500 transition-all" style={{ width: `${procurementProgress}%` }} /></div>
            </section>
            {actions.has('mark_request_completed') ? (
              <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm print:hidden">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <h2 className="text-lg font-bold text-emerald-950">{uiText(dispositionClosure?.can_close && !completionReadiness.canComplete ? "Close with exceptions" : "Request completion")}</h2>
                    <p className="text-sm text-emerald-800">{uiText(dispositionClosure?.can_close && !completionReadiness.canComplete ? "Final item decisions are recorded. You may close this legacy request with exceptions; outstanding or unverified fulfillment will be preserved." : "Complete the request when every eligible demand line has verified accepted receiving or department handoff evidence.")}</p>
                    {completionReadiness.incompleteItems.length > 0 ? <p className="mt-1 text-xs font-semibold text-rose-700">{completionReadiness.incompleteItems.length}{" "}{uiText("demand line(s) still need verified fulfillment evidence.")}</p> : null}
                  </div>
                  <button onClick={dispositionClosure?.can_close && !completionReadiness.canComplete ? closeFinalDispositions : markRequestCompleted} disabled={submitting || (!completionReadiness.canComplete && !dispositionClosure?.can_close)} aria-describedby={!completionReadiness.canComplete && !dispositionClosure?.can_close ? "request-completion-blocker" : undefined} className={`rounded-lg px-4 py-2 text-sm font-semibold text-white ${completionReadiness.canComplete ? 'bg-emerald-600 hover:bg-emerald-700' : dispositionClosure?.can_close ? 'bg-amber-700 hover:bg-amber-800' : 'bg-slate-300 cursor-not-allowed'}`}>{dispositionClosure?.can_close && !completionReadiness.canComplete ? uiText('Close with exceptions') : uiText("Mark Request as Completed")}</button>
                </div>
              </section>
            ) : null}
            <div className="grid gap-6 lg:grid-cols-3">
              <section className="rounded-2xl bg-white p-6 shadow-sm lg:col-span-2">
                <h2 className="text-lg font-bold text-slate-900">{uiText("Request summary")}</h2>
                <dl className="mt-4 grid gap-4 sm:grid-cols-2">
                  <div><dt className="text-xs uppercase text-slate-500">{uiText("Justification")}</dt><dd className="mt-1 text-slate-800">{request.justification || '—'}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">{uiText("Intended use")}</dt><dd className="mt-1 text-slate-800">{request.intended_use || '—'}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">{uiText("Estimated cost")}</dt><dd className="mt-1 text-slate-800">{formatMoney(request.estimated_cost)}</dd></div>
                  <div><dt className="text-xs uppercase text-slate-500">{uiText("Required delivery")}</dt><dd className="mt-1 text-slate-800">{formatDate(request.required_delivery_date)}</dd></div>
                </dl>
              </section>
              <RequestOverviewReview
                request={request}
                summary={summary}
                unfinishedCount={completionReadiness.incompleteItems.length}
                onNavigate={setActiveTab}
              />
            </div>
            {priority ? <section aria-labelledby="request-priority-heading" className="rounded-2xl border border-blue-200 bg-blue-50 p-5">
              <h2 id="request-priority-heading" className="text-lg font-bold text-blue-950">{uiText("Procurement Priority")}</h2>
              <dl className="mt-3 grid gap-3 text-sm sm:grid-cols-3">
                {priority.department_rank !== undefined && <div><dt className="text-slate-500">{uiText("Department Rank")}</dt><dd className="font-semibold">{priority.department_rank ?? '—'}</dd></div>}
                {priority.institutional_rank !== undefined && <div><dt className="text-slate-500">{uiText("Institutional Rank")}</dt><dd className="font-semibold">{priority.institutional_rank ?? '—'}</dd></div>}
                {priority.system_score !== undefined && <div><dt className="text-slate-500">{uiText("IPPS Score")}</dt><dd className="font-semibold">{priority.system_score ?? '—'}</dd></div>}
                {priority.system_tier !== undefined && <div><dt className="text-slate-500">{uiText("Tier")}</dt><dd className="font-semibold">{priority.system_tier ?? '—'}</dd></div>}
                {priority.priority_group !== undefined && <div><dt className="text-slate-500">{uiText("Priority Group")}</dt><dd className="font-semibold">{priority.priority_group || '—'}</dd></div>}
                {priority.last_recalculated_at !== undefined && <div><dt className="text-slate-500">{uiText("Last Recalculated")}</dt><dd className="font-semibold">{formatDateTime(priority.last_recalculated_at)}</dd></div>}
              </dl>
              {priority.procurement_case_id ? <Link to={`/procurement-priorities/manage?case=${priority.procurement_case_id}`} className="mt-3 inline-block font-semibold text-blue-700">{uiText("View Priority Details")}</Link> : null}
            </section> : null}
          </div>
        )}

        {actions.has('resolve_item_identity') && items.some(needsItemIdentity) && <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"><p>{uiText("Some items still need Item Master identity. Resolve them from the Items tab. Management controls temporary free-text procurement during catalog setup.")}</p><button type="button" onClick={() => setActiveTab('Items')} className="rounded-lg border border-amber-300 bg-white px-3 py-2 font-semibold">{uiText("Review item identities")}</button></div>}
        {activeTab === 'Items' && (
          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <div className="flex flex-wrap items-end justify-between gap-3 border-b border-slate-200 px-4 py-3 print:hidden">
              <div>
                <h2 className="text-lg font-bold text-slate-900">{uiText("Requested items")}</h2>
                <p className="text-xs text-slate-500">{uiText("Sorting only changes this view and does not update the saved request.")}</p>
              </div>
              <div className="flex flex-1 flex-wrap items-end justify-end gap-2">
                <label className="min-w-[15rem] text-xs font-semibold text-slate-600">{uiText("Search items")}<input type="search" value={itemQuery} onChange={(event) => setItemQuery(event.target.value)} placeholder={uiText("Name, specs, supplier, or ID")} className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm font-normal" /></label>
              </div>
            </div>
            {stockProcurementMessage && (
              <p role="status" className="border-b border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
                {uiText(stockProcurementMessage)}
              </p>
            )}
            <RequestItemsFocus
              items={items}
              counts={{ remaining: items.filter(hasRemainingItemQuantity).length, identity: items.filter(needsItemIdentity).length }}
              value={itemFocus}
              onChange={setItemFocus}
              visibleCount={displayedItems.length}
              filtered={Boolean(itemQuery.trim()) || itemStatusFilter !== 'all' || itemFocus !== 'all' || Object.values(columnFilters).some(value => value.trim())}
              onReset={() => { setItemQuery(''); setItemStatusFilter('all'); setItemFocus('all'); setColumnFilters({}); }}
            />
            {canBulkUpdate ? <div className="mb-3 flex flex-wrap items-center gap-3 print:hidden">
              <span role="status">{uiText("{{count}} items selected", { count: selectedItems.length })}</span>
              <button type="button" disabled={!selectedItems.length || submitting || refreshing} onClick={() => setBulkStatus({ requestId, items: [...selectedItems] })} className="rounded-lg bg-rose-600 px-3 py-2 text-sm font-semibold text-white disabled:opacity-50">{uiText("Change selected item status")}</button>
              <button type="button" disabled={!selectedItems.length || submitting} onClick={() => setSelectedItemIds([])} className="rounded-lg border px-3 py-2 text-sm">{uiText("Clear selection")}</button>
              <span className="text-xs text-slate-500">{uiText("Selection applies to visible eligible items and clears when filters change.")}</span>
            </div> : null}
            <WorkspaceTableScroll className="overflow-x-auto">
              <table className="min-w-full divide-y divide-slate-200 text-sm">
                <thead className="bg-slate-100 text-left text-xs text-slate-600">
                  <tr>
                    {canBulkUpdate ? <th className="px-4 py-3 print:hidden"><input type="checkbox" aria-label={uiText("Select all visible eligible items")} disabled={!selectableItems.length || submitting || refreshing} checked={allVisibleSelected} ref={node => { if (node) node.indeterminate = selectedItems.length > 0 && !allVisibleSelected; }} onChange={event => setSelectedItemIds(event.target.checked ? selectableItems.map(workspaceItemId) : [])} /></th> : null}
                    {itemColumns.map(column => {
                      const direction = itemSort?.key === column.key ? itemSort.direction : undefined;
                      const label = uiText(column.label);
                      return <th key={column.key} scope="col" aria-sort={direction} className="px-3 py-2">
                        <button type="button" onClick={() => changeSort(column.key)} className="flex min-h-8 items-center gap-1 whitespace-nowrap text-start uppercase hover:text-slate-950 focus-visible:outline focus-visible:outline-2">
                          {label}<span aria-hidden="true" className="print:hidden">{direction === 'ascending' ? '↑' : direction === 'descending' ? '↓' : '↕'}</span>
                        </button>
                      </th>;
                    })}
                    <th scope="col" className="px-4 py-3 uppercase print:hidden">{uiText("Actions")}</th>
                  </tr>
                  <tr className="bg-slate-50 print:hidden">
                    {canBulkUpdate && <td />}
                    {itemColumns.map(column => {
                      const label = uiText('Filter by {{column}}', { column: uiText(column.label) });
                      const inputClass = 'w-full min-w-[5rem] rounded border border-slate-300 bg-white px-2 py-1.5 text-xs';
                      return <td key={column.key} className="px-3 pb-2">
                        {column.key === 'status' ? (
                          <select aria-label={label} value={itemStatusFilter} onChange={event => setItemStatusFilter(event.target.value)} className={inputClass}>
                            <option value="all">{uiText('All statuses')}</option>
                            {statusOptions.map(status => <option key={status} value={status}>{uiText(workflowLabel(status))}</option>)}
                          </select>
                        ) : (
                          <input
                            aria-label={label}
                            type={column.numeric ? 'number' : 'search'}
                            step={column.numeric ? 'any' : undefined}
                            placeholder={uiText(column.numeric ? 'Exact value' : 'Filter')}
                            value={columnFilters[column.key] || ''}
                            onChange={event => {
                              const value = event.target.value;
                              setColumnFilters(previous => ({ ...previous, [column.key]: value }));
                            }}
                            className={inputClass}
                          />
                        )}
                      </td>;
                    })}
                    <td />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {displayedItems.map((item) => <tr key={item.item_id || item.id} className="align-top">{canBulkUpdate ? <td className="px-4 py-3 print:hidden"><input type="checkbox" aria-label={uiText("Select {{item}} (#{{id}})", { item: item.item_name, id: workspaceItemId(item) })} disabled={isRejectedItem(item) || !workspaceItemId(item) || submitting || refreshing} checked={selectedItems.some(selected => workspaceItemId(selected) === workspaceItemId(item))} onChange={event => toggleItemSelection(item, event.target.checked)} /></td> : null}<td className="px-4 py-3"><p className="font-semibold text-slate-900">{item.item_name}</p><p className="text-xs text-slate-500">{item.brand || item.category || ''}</p><p className="mt-1 text-xs text-amber-700">{(item.catalog_status && uiText(workflowLabel(item.catalog_status))) || (item.generic_item_id ? uiText("Catalog identity linked") : item.request_mode === 'service' ? uiText("Service item") : item.request_mode === 'approved_free_text_exception' ? uiText("Approved free-text exception") : uiText("Identity unresolved"))}{item.generic_item_id ? ` · Generic #${item.generic_item_id}` : ''}</p></td><td className="max-w-xs whitespace-pre-wrap px-4 py-3 text-slate-700">{item.specs || '—'}</td><td className="max-w-xs whitespace-pre-wrap px-4 py-3 text-slate-700">{item.intended_use || '—'}</td><td className="px-4 py-3">{uiText(workflowLabel(item.unit_of_measure || '—'))}</td><td className="px-4 py-3">{item.requested_quantity}</td><td className="px-4 py-3">{item.purchased_quantity}</td><td className="px-4 py-3">{item.remaining_quantity}</td><td className="px-4 py-3"><StatusBadge>{getWorkspaceItemStatus(item)}</StatusBadge></td><td className="px-4 py-3">{item.supplier_name || '—'}</td><td className="px-4 py-3">{formatMoney(item.unit_cost)}</td><td className="px-4 py-3 print:hidden"><div className="flex flex-wrap gap-2">{actions.has('register_procurement_entry') && !isRejectedItem(item) ? <button onClick={() => openProcurementModal(item)} className="rounded bg-purple-50 px-3 py-1 text-xs font-semibold text-purple-700">{uiText("Register")}</button> : null}{actions.has('resolve_item_identity') && !isRejectedItem(item) ? <button onClick={() => setResolutionItem(item)} className="rounded bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">{uiText("Resolve identity")}</button> : null}<button onClick={() => { setHistoryItem(item); setActiveTab('Procurement'); }} className="rounded bg-slate-100 px-3 py-1 text-xs font-semibold">{uiText("History")}</button>{actions.has('add_note') ? <button onClick={() => { setNoteTarget(item); setNoteModalOpen(true); }} className="rounded bg-blue-50 px-3 py-1 text-xs font-semibold text-blue-700">{uiText("Add Note")}</button> : null}{actions.has('mark_item_unable_to_procure') && !isRejectedItem(item) ? <><button onClick={() => openItemStatusModal(item, 'completed')} className="rounded bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{uiText("Close as Completed")}</button><button onClick={() => openItemStatusModal(item, 'not_procured')} className="rounded bg-rose-50 px-3 py-1 text-xs font-semibold text-rose-700">{uiText("Not Procured")}</button><button onClick={() => openItemStatusModal(item, 'canceled')} className="rounded bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">{uiText("Cancel Item")}</button></> : null}</div></td></tr>)}
                  {displayedItems.length === 0 ? <tr><td colSpan={canBulkUpdate ? 12 : 11} className="p-6"><EmptyState>{items.length === 0 ? uiText("No requested items found.") : uiText("No items match the current filters.")}</EmptyState></td></tr> : null}
                </tbody>
              </table>
            </WorkspaceTableScroll>
          </section>
        )}

        {activeTab === 'Approvals' && <RequestApprovalsReview approvals={approvals} />}

        {activeTab === 'Procurement' && (
          <section className="space-y-4">
            {actions.has('register_procurement_entry') && procurableItems.length > 0 ? <button onClick={() => openProcurementModal(isRejectedItem(historyItem) ? procurableItems[0] : (historyItem || procurableItems[0]))} className="rounded-lg bg-purple-600 px-4 py-2 text-sm font-semibold text-white print:hidden">{uiText("Register Procurement Entry")}</button> : null}
            {Object.entries(groupedProcurementEvents).filter(([itemId]) => !historyItem || String(historyItem.item_id || historyItem.id) === String(itemId)).map(([itemId, group]) => <div key={itemId} className="rounded-2xl bg-white p-5 shadow-sm"><h3 className="text-lg font-bold text-slate-900">{group.item_name}</h3><WorkspaceTableScroll className="mt-4 overflow-x-auto"><table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-slate-500"><tr><th className="py-2 pr-4">{uiText("Date")}</th><th className="py-2 pr-4">{uiText("Purchased as")}</th><th className="py-2 pr-4">{uiText("Requested qty")}</th><th className="py-2 pr-4">{uiText("Previous")}</th><th className="py-2 pr-4">{uiText("New")}</th><th className="py-2 pr-4">{uiText("Remaining")}</th><th className="py-2 pr-4">{uiText("Unit cost")}</th><th className="py-2 pr-4">{uiText("Supplier")}</th><th className="py-2 pr-4">{uiText("Note / approval")}</th></tr></thead><tbody>{group.events.map((event) => <tr key={event.event_id} className="border-t"><td className="py-2 pr-4">{formatDate(event.procurement_date || event.created_at)}</td><td className="py-2 pr-4">{event.procurement_quantity || event.event_quantity} {event.procurement_unit_of_measure || ''}{Number(event.units_per_package || 1) > 1 ? ` × ${event.units_per_package}` : ''}</td><td className="py-2 pr-4">{event.event_quantity}</td><td className="py-2 pr-4">{event.previous_purchased_quantity}</td><td className="py-2 pr-4">{event.new_purchased_quantity}</td><td className="py-2 pr-4">{event.remaining_quantity}</td><td className="py-2 pr-4">{formatMoney(event.unit_cost)}</td><td className="py-2 pr-4">{event.supplier_name || '—'}</td><td className="py-2 pr-4"><div>{event.note || '—'}</div>{event.overage_approval_status === 'pending' ? <div className="mt-2"><StatusBadge>{uiText("Pending SCM approval")}</StatusBadge>{actions.has('decide_procurement_overage') ? <div className="mt-2 flex gap-2"><button disabled={submitting} onClick={() => decideOverage(event.event_id, 'approved')} className="rounded bg-emerald-600 px-2 py-1 text-xs font-semibold text-white">{uiText("Approve overage")}</button><button disabled={submitting} onClick={() => decideOverage(event.event_id, 'rejected')} className="rounded bg-rose-600 px-2 py-1 text-xs font-semibold text-white">{uiText("Reject")}</button></div> : null}</div> : event.overage_approval_status && event.overage_approval_status !== 'not_required' ? <div className="mt-2"><StatusBadge>{`Overage ${event.overage_approval_status}`}</StatusBadge></div> : null}</td></tr>)}</tbody></table></WorkspaceTableScroll></div>)}
            {historyItem ? <button onClick={() => setHistoryItem(null)} className="text-sm font-semibold text-blue-700 print:hidden">{uiText("Show all procurement history")}</button> : null}
            {procurementEvents.length === 0 ? <EmptyState>{uiText("No procurement events yet.")}</EmptyState> : null}
          </section>
        )}

        {activeTab === 'Timeline' && <RequestTimeline events={timeline} />}

        {activeTab === 'Documents' && (
          <section className="space-y-4">
            {['request', 'item', 'rfq', 'quotation', 'po', 'grn', 'invoice', 'inspection', 'contract'].map((group) => <div key={group} className="rounded-2xl bg-white p-5 shadow-sm"><h3 className="font-bold capitalize text-slate-900">{uiText("{{kind}} documents", { kind: uiText(documentLabels[group]) })}</h3><div className="mt-3 grid gap-3 md:grid-cols-2">{(groupedAttachments[group] || []).map((attachment) => <a key={attachment.id} href={attachment.file_path} target="_blank" rel="noreferrer" className="rounded-xl border border-slate-200 p-3 text-sm hover:bg-slate-50"><p className="font-semibold text-blue-700">{attachment.file_name}</p><p className="text-xs text-slate-500">{uiText("Uploaded by")}{" "}{attachment.uploaded_by_name || '—'} • {formatDateTime(attachment.uploaded_at)}</p></a>)}</div>{(groupedAttachments[group] || []).length === 0 ? <p className="mt-2 text-sm text-slate-400">{uiText("No files.")}</p> : null}</div>)}
          </section>
        )}

        {activeTab === 'Linked Records' && (
          <section className="grid gap-4 lg:grid-cols-2">
            {Object.entries({ RFQs: linkedRecords.rfqs || [], Quotations: linkedRecords.quotations || [], POs: linkedRecords.purchase_orders || [], GRNs: linkedRecords.grns || [], Inspections: linkedRecords.inspections || [], Invoices: linkedRecords.invoices || [], Contracts: linkedRecords.contracts || [], Payments: linkedRecords.payments || [] }).map(([label, records]) => <div key={label} className="rounded-2xl bg-white p-5 shadow-sm"><h3 className="font-bold text-slate-900">{label}</h3><div className="mt-3 space-y-3">{records.map((record) => <div key={`${label}-${record.id}`} className="rounded-xl border border-slate-200 p-3 text-sm"><div className="flex items-start justify-between gap-2"><div><p className="font-semibold text-slate-900">{record.title || record.po_number || record.invoice_number || record.receipt_number || record.reference_number || `Record #${record.id}`}</p><p className="text-xs text-slate-500">{record.status || record.acceptance_status || record.supplier_name || record.vendor || record.supplier || '—'}</p></div><Link to={`/requests/${requestId}/procure-to-pay`} className="text-xs font-semibold text-blue-700 print:hidden">{uiText("Open")}</Link></div></div>)}{records.length === 0 ? <p className="text-sm text-slate-400">{uiText("No linked records.")}</p> : null}</div></div>)}
          </section>
        )}

        {activeTab === 'Communication' && (
          <section className="space-y-4">
            {actions.has('add_note') ? <button onClick={() => setNoteModalOpen(true)} className="rounded-lg bg-slate-700 px-4 py-2 text-sm font-semibold text-white print:hidden">{uiText("Add Note")}</button> : null}
            {notes.map((note) => <div key={note.log_id || note.note_id} className="rounded-2xl bg-white p-5 shadow-sm"><div className="flex flex-wrap justify-between gap-2"><h3 className="font-bold text-slate-900">{note.action || note.note_type}</h3><span className="text-xs text-slate-500">{formatDateTime(note.created_at)}</span></div><p className="mt-2 text-sm text-slate-700">{note.comments || '—'}</p><p className="mt-2 text-xs text-slate-500">{uiText("By")}{" "}{note.actor_name || uiText("System")} • {note.note_type}</p></div>)}
            {notes.length === 0 ? <EmptyState>{uiText("No notes or request logs yet.")}</EmptyState> : null}
          </section>
        )}

        {activeTab === 'Audit' && (
          <section className="overflow-hidden rounded-2xl bg-white shadow-sm">
            <WorkspaceTableScroll className="overflow-x-auto"><table className="min-w-full divide-y divide-slate-200 text-sm"><thead className="bg-slate-100 text-left text-xs uppercase text-slate-500"><tr><th className="px-4 py-3">{uiText("Time")}</th><th className="px-4 py-3">{uiText("Actor")}</th><th className="px-4 py-3">{uiText("Action")}</th><th className="px-4 py-3">{uiText("Target")}</th><th className="px-4 py-3">{uiText("Description")}</th></tr></thead><tbody className="divide-y divide-slate-100">{auditLogs.map((audit) => <tr key={audit.id}><td className="px-4 py-3">{formatDateTime(audit.created_at)}</td><td className="px-4 py-3">{audit.actor_name || uiText("System")}</td><td className="px-4 py-3">{audit.action || '—'}</td><td className="px-4 py-3">{audit.target_type || 'request'} #{audit.target_id || requestId}</td><td className="px-4 py-3">{audit.description || JSON.stringify(audit.details || {})}</td></tr>)}{auditLogs.length === 0 ? <tr><td colSpan="5" className="p-6"><EmptyState>{uiText("No audit records found.")}</EmptyState></td></tr> : null}</tbody></table></WorkspaceTableScroll>
          </section>
        )}
      </main>

      {resolutionItem && <ItemIdentityResolutionDialog requestId={requestId} item={resolutionItem} onClose={() => setResolutionItem(null)} onSaved={async () => { setResolutionItem(null); await fetchWorkspace(true); }} />}
      {procurementModalOpen && (
        <ModalShell title={uiText("Register Procurement Entry")} onClose={() => setProcurementModalOpen(false)}>
          <form onSubmit={submitProcurementEvent} className="space-y-4">
            <div className="grid gap-3 sm:grid-cols-[1fr_2fr]">
              <label className="block text-sm font-semibold text-slate-700">{uiText("Search items")}<input type="search" value={procurementItemSearch} onChange={(event) => setProcurementItemSearch(event.target.value)} placeholder={uiText("Search by item, brand, specs, intended use, or supplier")} className="mt-1 w-full rounded-lg border border-slate-300 p-2" /></label>
              <label className="block text-sm font-semibold text-slate-700">{uiText("Item")}<select value={procurementForm.item_id} onChange={(event) => setProcurementForm((prev) => ({ ...prev, item_id: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2" required>{filteredProcurementItems.map((item) => <option key={item.item_id || item.id} value={item.item_id || item.id}>{item.item_name}</option>)}</select></label>
            </div>
            {procurementError && <div role="alert" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">{procurementError}{actions.has('resolve_item_identity') && selectedProcurementItem && <button type="button" className="ml-3 font-semibold underline" onClick={() => { setProcurementModalOpen(false); setResolutionItem(selectedProcurementItem); }}>{uiText("Resolve selected item")}</button>}<Link className="ml-3 underline" to="/item-master">{uiText("Open Item Master")}</Link></div>}
            {filteredProcurementItems.length === 0 ? <p className="rounded-lg border border-dashed border-slate-300 p-3 text-sm text-slate-500">{uiText("No items match that search.")}</p> : null}
            {selectedProcurementItem ? <div className="grid gap-3 rounded-xl bg-slate-50 p-3 text-sm sm:grid-cols-3"><span>{uiText("Requested:")}{" "}<b>{selectedProcurementItem.requested_quantity} {uiText(workflowLabel(selectedProcurementItem.unit_of_measure || ''))}</b></span><span>{uiText("Purchased:")}{" "}<b>{selectedProcurementItem.purchased_quantity} {uiText(workflowLabel(selectedProcurementItem.unit_of_measure || ''))}</b></span><span>{uiText("Remaining:")}{" "}<b>{selectedProcurementItem.remaining_quantity} {uiText(workflowLabel(selectedProcurementItem.unit_of_measure || ''))}</b></span><span className="sm:col-span-3">{uiText("Specs:")}{" "}<b>{selectedProcurementItem.specs || '—'}</b></span><span className="sm:col-span-3">{uiText("Intended use:")}{" "}<b>{selectedProcurementItem.intended_use || '—'}</b></span></div> : null}
            <div className="grid gap-4 sm:grid-cols-2"><label className="block text-sm font-semibold text-slate-700">{uiText("Purchased quantity")}<input type="number" min="1" step="1" value={procurementForm.procurement_quantity} onChange={(event) => setProcurementForm((prev) => ({ ...prev, procurement_quantity: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2" required /></label><label className="block text-sm font-semibold text-slate-700">{uiText("Purchasing unit of measure")}<input type="text" value={procurementForm.procurement_unit_of_measure} onChange={(event) => setProcurementForm((prev) => ({ ...prev, procurement_unit_of_measure: event.target.value }))} placeholder={selectedProcurementItem?.unit_of_measure || 'Box, case, piece…'} className="mt-1 w-full rounded-lg border border-slate-300 p-2" required /></label><label className="block text-sm font-semibold text-slate-700">{uiText("Requested units per purchased unit")}<input type="number" min="1" step="1" value={procurementForm.units_per_package} onChange={(event) => setProcurementForm((prev) => ({ ...prev, units_per_package: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2" required /><span className="mt-1 block text-xs font-normal text-slate-500">{uiText("Use 1 when the purchasing and requested units are the same.")}</span></label><label className="block text-sm font-semibold text-slate-700">{uiText("Cost per purchased unit")}<input type="number" min="0" step="0.01" required value={procurementForm.unit_cost} onChange={(event) => setProcurementForm((prev) => ({ ...prev, unit_cost: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2" /></label><label className="block text-sm font-semibold text-slate-700">{uiText("Supplier")}<select value={procurementForm.supplier_id} onChange={(event) => setProcurementForm((prev) => ({ ...prev, supplier_id: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2"><option value="">{uiText("No supplier selected")}</option>{suppliers.map((supplier) => <option key={supplier.id} value={supplier.id}>{supplier.name}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">{uiText("Procurement date")}<input type="date" value={procurementForm.procurement_date} onChange={(event) => setProcurementForm((prev) => ({ ...prev, procurement_date: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2" /></label></div>
            {Number(procurementForm.procurement_quantity) > 0 && Number(procurementForm.units_per_package) > 0 ? <div className="rounded-xl border border-blue-200 bg-blue-50 p-3 text-sm text-blue-900"><b>{Number(procurementForm.procurement_quantity).toLocaleString()} {procurementForm.procurement_unit_of_measure || 'purchasing units'}</b> × <b>{Number(procurementForm.units_per_package).toLocaleString()}</b> = <b>{(Number(procurementForm.procurement_quantity) * Number(procurementForm.units_per_package)).toLocaleString()} {uiText(workflowLabel(selectedProcurementItem?.unit_of_measure || uiText("Requested units")))}</b>. {procurementForm.unit_cost !== '' ? <>{uiText("Normalized cost:")}{" "}<b>{(Number(procurementForm.unit_cost) / Number(procurementForm.units_per_package)).toLocaleString(undefined, { maximumFractionDigits: 6 })}</b>{" "}{uiText("per")}{" "}{uiText(workflowLabel(selectedProcurementItem?.unit_of_measure || uiText("Requested unit")))}.</> : null}</div> : null}
            {Number(procurementForm.procurement_quantity) * Number(procurementForm.units_per_package) > Number(selectedProcurementItem?.remaining_quantity || 0) ? <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900"><b>{uiText("SCM approval required.")}</b>{" "}{uiText("This entry exceeds the remaining requested quantity. It will stay pending and will not change purchased totals until SCM approves it. Add a justification in the note below.")}</div> : null}
            <label className="block text-sm font-semibold text-slate-700">{uiText("Note")}<textarea value={procurementForm.procurement_note} onChange={(event) => setProcurementForm((prev) => ({ ...prev, procurement_note: event.target.value }))} className="mt-1 min-h-24 w-full rounded-lg border border-slate-300 p-2" /></label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setProcurementModalOpen(false)} className="rounded-lg border px-4 py-2">{uiText("Cancel")}</button><button disabled={submitting} className="rounded-lg bg-purple-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{submitting ? uiText("Saving…") : uiText("Save entry")}</button></div>
          </form>
        </ModalShell>
      )}

      <AiAssistantDrawer open={aiDrawerOpen} onClose={() => setAiDrawerOpen(false)} requestId={requestId} />

      {bulkStatus?.requestId === requestId && (
        <BulkItemStatusDialog key={requestId} items={bulkStatus.items} canUpdate={canBulkUpdate}
          onBusyChange={setSubmitting}
          onClose={() => { setBulkStatus(null); setSelectedItemIds([]); }}
          onFinished={async () => { setSelectedItemIds([]); await fetchWorkspace(true); }} />
      )}

      {itemStatusModalOpen && (
        <ModalShell title={itemStatusTarget ? uiText("Finalize {{item}}", { item: itemStatusTarget.item_name }) : uiText("Finalize Item")} onClose={() => { setItemStatusModalOpen(false); setItemStatusTarget(null); }}>
          <form onSubmit={submitItemStatus} className="space-y-4">
            <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{uiText("Use this to manually close an item when no further procurement will happen, including partially procured items whose remaining quantity will not be purchased.")}</p>
            <label className="block text-sm font-semibold text-slate-700">{uiText("Final item status")}<select value={itemStatusForm.procurement_status} onChange={(event) => setItemStatusForm((prev) => ({ ...prev, procurement_status: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2"><option value="completed">{uiText("Completed / Close remaining quantity")}</option><option value="not_procured">{uiText("Not Procured / Will not be purchased")}</option><option value="canceled">{uiText("Canceled")}</option></select></label>
            <label className="block text-sm font-semibold text-slate-700">{uiText("Reason / note")}<textarea value={itemStatusForm.procurement_comment} onChange={(event) => setItemStatusForm((prev) => ({ ...prev, procurement_comment: event.target.value }))} className="mt-1 min-h-28 w-full rounded-lg border border-slate-300 p-2" placeholder={uiText("Explain why this item is being closed and whether any remaining quantity will not be purchased.")} /></label>
            <div className="flex justify-end gap-2"><button type="button" onClick={() => setItemStatusModalOpen(false)} className="rounded-lg border px-4 py-2">{uiText("Cancel")}</button><button disabled={submitting} className="rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white disabled:opacity-50">{submitting ? uiText("Saving…") : uiText("Save status")}</button></div>
          </form>
        </ModalShell>
      )}

      {noteModalOpen && (
        <ModalShell title={noteTarget ? uiText("Add Note for {{item}}", { item: noteTarget.item_name }) : uiText("Add Request Note")} onClose={() => { setNoteModalOpen(false); setNoteTarget(null); }}>
          <form onSubmit={submitNote} className="space-y-4"><label className="block text-sm font-semibold text-slate-700">{uiText("Note type")}<select value={noteForm.note_type} onChange={(event) => setNoteForm((prev) => ({ ...prev, note_type: event.target.value }))} className="mt-1 w-full rounded-lg border border-slate-300 p-2">{noteTypes.map((type) => <option key={type} value={type}>{uiText(workflowLabel(type))}</option>)}</select></label><label className="block text-sm font-semibold text-slate-700">{uiText("Note")}<textarea value={noteForm.note} onChange={(event) => setNoteForm((prev) => ({ ...prev, note: event.target.value }))} className="mt-1 min-h-32 w-full rounded-lg border border-slate-300 p-2" required /></label><div className="flex justify-end gap-2"><button type="button" onClick={() => setNoteModalOpen(false)} className="rounded-lg border px-4 py-2">{uiText("Cancel")}</button><button disabled={submitting} className="rounded-lg bg-slate-800 px-4 py-2 font-semibold text-white disabled:opacity-50">{submitting ? uiText("Saving…") : uiText("Add note")}</button></div></form>
        </ModalShell>
      )}
    </div>
  );
};

export default RequestDetailWorkspace;
