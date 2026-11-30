import React, { useEffect, useRef, useState } from "react";
import api from "../../api/axios";
import useUiTranslation from "../../utils/useUiTranslation";

export const workspaceItemId = (item) => {
  const id = Number(item?.item_id ?? item?.id);
  return Number.isSafeInteger(id) && id > 0 ? String(id) : null;
};

// These are the workspace's existing final-decision actions. Buying/receiving
// quantities still requires the dedicated procurement/receipt workflows.
const statuses = [
  ["not_procured", "Not Procured / Will not be purchased"],
  ["completed", "Completed / Close remaining quantity"],
  ["canceled", "Canceled"],
];

export default function BulkItemStatusDialog({
  items,
  canUpdate,
  onClose,
  onFinished,
  onBusyChange,
}) {
  const uiText = useUiTranslation();
  const [status, setStatus] = useState("not_procured");
  const [reason, setReason] = useState("");
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [notice, setNotice] = useState("");
  const running = useRef(false);
  const generation = useRef(0);
  const mounted = useRef(false);
  const allowed = useRef(canUpdate);
  allowed.current = canUpdate;
  useEffect(() => {
    mounted.current = true;
    generation.current += 1;
    return () => {
      mounted.current = false;
      generation.current += 1;
      onBusyChange(false);
    };
  }, [onBusyChange]);

  const submit = async (event) => {
    event.preventDefault();
    if (
      running.current ||
      result ||
      !canUpdate ||
      !reason.trim() ||
      reason.trim().length > 2000 ||
      !statuses.some(([s]) => s === status)
    )
      return;
    const reviewed = [
      ...new Map(
        items
          .filter((item) => workspaceItemId(item))
          .map((item) => [workspaceItemId(item), item]),
      ).values(),
    ];
    if (!reviewed.length) return;
    const epoch = generation.current;
    running.current = true;
    setSaving(true);
    onBusyChange(true);
    const outcomes = [];
    try {
      for (let index = 0; index < reviewed.length; index += 1) {
        // Navigation/unmount stops the queue; a request already sent may commit.
        // Never retry an uncertain write automatically.
        if (!mounted.current || epoch !== generation.current) return;
        const item = reviewed[index];
        if (!allowed.current) {
          setNotice(
            uiText("Permission to update item status is no longer available."),
          );
          outcomes.push(
            ...reviewed
              .slice(index)
              .map((next) => ({ item: next, state: "not_attempted" })),
          );
          break;
        }
        try {
          await api.put(
            `/requested-items/${workspaceItemId(item)}/procurement-status`,
            {
              procurement_status: status,
              procurement_comment: reason.trim(),
            },
          );
          outcomes.push({ item, state: "updated" });
        } catch (error) {
          const message =
            error.response?.data?.error ||
            error.response?.data?.message ||
            error.message;
          outcomes.push({
            item,
            state: "unconfirmed",
            message:
              typeof message === "string"
                ? message
                : uiText("Update could not be confirmed."),
          });
          outcomes.push(
            ...reviewed
              .slice(index + 1)
              .map((next) => ({ item: next, state: "not_attempted" })),
          );
          break;
        }
      }
      if (!mounted.current || epoch !== generation.current) return;
      setResult(outcomes);
      await onFinished();
    } finally {
      if (mounted.current && epoch === generation.current) {
        running.current = false;
        setSaving(false);
        onBusyChange(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 print:hidden">
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="bulk-item-status-title"
        aria-busy={saving}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl"
      >
        <h2 id="bulk-item-status-title" className="text-xl font-bold">
          {uiText("Change selected item status")}
        </h2>
        <p className="my-3 rounded bg-amber-50 p-3 text-sm text-amber-900">
          {uiText(
            "Completed closes the remaining procurement quantity. It does not record a purchase, receipt, delivery or request completion.",
          )}
        </p>
        <p className="mb-3 text-sm">
          {uiText(
            "Items are saved individually. The batch stops at the first error; earlier updates remain saved. No automatic retry is performed.",
          )}
        </p>
        {result ? (
          <>
            <p role="status" className="my-3 font-semibold">
              {uiText("Updated {{updated}} of {{total}} selected items.", {
                updated: result.filter((r) => r.state === "updated").length,
                total: result.length,
              })}
            </p>
            {notice ? (
              <p role="alert" className="my-3 text-red-700">
                {notice}
              </p>
            ) : null}
            <ul className="space-y-2">
              {result.map(({ item, state, message }) => (
                <li key={workspaceItemId(item)} className="rounded border p-2">
                  <strong>
                    {item.item_name} (#{workspaceItemId(item)})
                  </strong>
                  :{" "}
                  {uiText(
                    state === "updated"
                      ? "Updated"
                      : state === "not_attempted"
                        ? "Not attempted"
                        : "Update not confirmed",
                  )}
                  {message ? (
                    <p role="alert" className="text-sm text-red-700">
                      {message}
                    </p>
                  ) : null}
                </li>
              ))}
            </ul>
            {result.some((r) => r.state !== "updated") ? (
              <p className="my-3 text-sm text-amber-900">
                {uiText(
                  "Review the refreshed item statuses before selecting items again. An unconfirmed update may have reached the server.",
                )}
              </p>
            ) : null}
            <button
              type="button"
              disabled={saving}
              onClick={onClose}
              className="mt-4 rounded-lg border px-4 py-2"
            >
              {uiText("Close")}
            </button>
          </>
        ) : (
          <form
            aria-label={uiText("Change selected item status")}
            onSubmit={submit}
            className="space-y-4"
          >
            <ul className="max-h-48 overflow-y-auto rounded border p-3">
              {items.map((item) => (
                <li key={workspaceItemId(item)}>
                  {item.item_name} (#{workspaceItemId(item)}) ·{" "}
                  {uiText("Remaining")}: {item.remaining_quantity ?? "—"}
                </li>
              ))}
            </ul>
            <label className="block font-semibold">
              {uiText("Final item status")}
              <select
                value={status}
                disabled={saving}
                onChange={(e) => setStatus(e.target.value)}
                className="mt-1 w-full rounded border p-2"
              >
                {statuses.map(([value, label]) => (
                  <option key={value} value={value}>
                    {uiText(label)}
                  </option>
                ))}
              </select>
            </label>
            <label className="block font-semibold">
              {uiText("Reason / note")}
              <textarea
                required
                maxLength={2000}
                disabled={saving}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="mt-1 min-h-28 w-full rounded border p-2"
              />
            </label>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={onClose}
                className="rounded-lg border px-4 py-2"
              >
                {uiText("Cancel")}
              </button>
              <button
                type="submit"
                disabled={saving || !canUpdate || !reason.trim()}
                className="rounded-lg bg-rose-600 px-4 py-2 font-semibold text-white disabled:opacity-50"
              >
                {saving ? uiText("Saving…") : uiText("Apply to selected items")}
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
