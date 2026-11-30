# Bulk final item decisions in the request workspace

## User workflow

1. Open a request workspace and its **Items** tab.
2. Tick individual rows, or **Select all visible eligible items**. Rejected items cannot be selected. Search/status/focus filters limit the selection; changing a filter clears it. Sorting retains selection by item ID.
3. Click **Change selected item status** and review the listed names, item IDs and remaining quantities.
4. Choose **Not procured**, **Completed / close remaining quantity**, or **Canceled**, enter the shared reason and apply. Canceling the dialog before applying sends no updates.
5. Review the per-item results. The workspace refreshes after the attempt; select items again only after reviewing current statuses.

These are existing final procurement decisions, not new purchase/receipt operations. Completed does not increase purchased quantities or prove receiving, delivery, payment or physical request completion. Actual procurement quantities still use Register Procurement. Existing request-completion and reviewed Close with exceptions rules remain unchanged.

## Authorization and execution

Bulk controls use the same server-provided `mark_item_unable_to_procure` action as the existing single-item controls. No hard-coded role list is introduced. Each selected item uses the existing authenticated `PUT /api/requested-items/:item_id/procurement-status` endpoint with only `procurement_status` and `procurement_comment`. Its current assignment/access, closed/rejected-request, transaction, financial handling and audit/notification rules remain authoritative. No backend, permission, schema or deployment code changes.

Updates are sequential, individual transactions, not an all-or-nothing batch. A common reason is stored through the existing endpoint for each item. A failure stops the queue: earlier successful updates remain saved, the failed update is conservatively shown as unconfirmed, and later items are shown as not attempted. There is no automatic retry, quantity synthesis or rollback claim. A lost response may follow a committed write; refresh and review before an explicit retry. Existing notifications may occur per successful item, as with individual edits.

Duplicate submissions and closing the dialog are disabled while saving. Permission loss stops subsequent writes. Leaving the request/unmounting the dialog stops queued writes; an already sent request may still commit. The results never claim it was canceled or rolled back. Reviewed batch state is discarded on changing requests or a failed reload, so returning cannot reopen a stale batch.

## Review and acceptance

- Select a subset and all filtered eligible lines; rejected lines remain disabled.
- Clear selection; change search/status/focus; sort and confirm selected IDs remain correct.
- Verify no bulk controls for a view-only user.
- Confirm each of the three statuses uses only the selected IDs and shared reason.
- Simulate a rejected second write after one success: show saved/unconfirmed/not-attempted results, refresh once, do not retry or send later items.
- Simulate network uncertainty, permission loss, double submit and navigation while a write is pending.
- Confirm existing single-item status, procurement registration, identity resolution and request completion flows remain available under their existing permissions.

No database migration required. No Supabase access, manual SQL execution, production deployment, standalone synchronization or infrastructure activation is performed during implementation. Existing CI may use disposable synthetic database fixtures; user-driven status saves retain the existing backend transaction behavior.
