import React, { useEffect, useRef, useState } from "react";
import api from "../api/axios";
import useUiTranslation from "../utils/useUiTranslation";
import DirectPermissionChoice from "./DirectPermissionChoice";
export default function OwnerAccessAdministration() {
  const uiText = useUiTranslation(),
    sequence = useRef(0),
    alive = useRef(true);
  const [directory, setDirectory] = useState(null),
    [view, setView] = useState(null);
  const [target, setTarget] = useState(""),
    [codes, setCodes] = useState([]);
  const [reason, setReason] = useState(""),
    [confirmation, setConfirmation] = useState("");
  const [reviewed, setReviewed] = useState(false),
    [busy, setBusy] = useState(false);
  const [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const load = async () => {
    const seq = ++sequence.current;
    setBusy(true);
    setView(null);
    setTarget("");
    setError("");
    setSuccess("");
    setDirectory(null);
    try {
      const r = await api.get("/permissions/owner-administration");
      if (alive.current && sequence.current === seq) setDirectory(r.data);
    } catch (e) {
      if (alive.current && sequence.current === seq)
        setError(
          e.response?.data?.message ||
            uiText("Unable to load owner administration."),
        );
    } finally {
      if (alive.current && sequence.current === seq) setBusy(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const select = async (id) => {
    const seq = ++sequence.current;
    setTarget(id);
    setView(null);
    setCodes([]);
    setReason("");
    setConfirmation("");
    setReviewed(false);
    setError("");
    setSuccess("");
    if (!id) return;
    setBusy(true);
    try {
      const r = await api.get(`/permissions/owner-administration/users/${id}`);
      if (
        r.data?.administration_mode !== "INSTITUTE_OWNER" ||
        r.data?.contract_version !== 2 ||
        r.data?.user_id !== Number(id) ||
        !r.data.version ||
        !Array.isArray(r.data.direct_permissions)
      )
        throw Error("Invalid owner editor response");
      if (alive.current && sequence.current === seq) {
        setView(r.data);
        setCodes(r.data.direct_permissions);
      }
    } catch (e) {
      if (alive.current && sequence.current === seq)
        setError(
          e.response?.data?.message ||
            uiText("Unable to load owner administration."),
        );
    } finally {
      if (alive.current && sequence.current === seq) setBusy(false);
    }
  };
  const changes = view
    ? [
        ...new Set([
          ...codes.filter((c) => !view.direct_permissions.includes(c)),
          ...view.direct_permissions.filter((c) => !codes.includes(c)),
        ]),
      ].sort()
    : [];
  const critical = changes.some((c) => view?.critical_permissions?.includes(c));
  const valid =
    view?.can_edit &&
    changes.length > 0 &&
    reviewed &&
    reason.trim().length >= 10 &&
    reason.trim().length <= 2000 &&
    (!critical || confirmation === view.critical_confirmation);
  const save = async () => {
    if (!valid || busy) return;
    const seq = sequence.current;
    setBusy(true);
    setError("");
    setSuccess("");
    try {
      const r = await api.put(
        `/permissions/owner-administration/users/${target}/direct-grants`,
        {
          contract_version: 2,
          direct_permissions: codes,
          expected_version: view.version,
          reason: reason.trim(),
          critical_confirmation: critical ? confirmation : "",
        },
      );
      if (alive.current && sequence.current === seq) {
        setView(r.data);
        setCodes(r.data.direct_permissions);
        setReason("");
        setConfirmation("");
        setReviewed(false);
        setSuccess(uiText("Owner access changes saved and audited."));
      }
    } catch (e) {
      if (alive.current && sequence.current === seq) {
        setView(null);
        setError(
          e.response?.data?.message ||
            uiText(
              "Access could not be saved. Reload the person and review again.",
            ),
        );
      }
    } finally {
      if (alive.current && sequence.current === seq) setBusy(false);
    }
  };
  const reasons = {
    SELF_EDIT_PROHIBITED: uiText(
      "Self editing is prohibited. Owner identity and access require independent review.",
    ),
    OWNER_ACCOUNT_PROTECTED: uiText(
      "Owner accounts are protected. Use the reviewed owner succession procedure.",
    ),
    PROTECTED_ADMINISTRATOR: uiText(
      "Implicit administrator access cannot be revoked with individual permission checkboxes.",
    ),
    INACTIVE_TARGET: uiText("Inactive accounts cannot be edited."),
    SCOPED_TARGET_REQUIRES_REVIEW: uiText(
      "This account has complex or foreign scopes and requires a separate access review.",
    ),
  };
  return (
    <section className="space-y-4">
      <h2 className="text-xl font-bold">
        {uiText("Owner access administration")}
      </h2>
      <p>
        {uiText(
          "Owner authority is explicit and limited to your institute. This page changes direct permissions, not role membership or role proposals.",
        )}
      </p>
      <button disabled={busy} onClick={load} className="rounded border p-2">
        {uiText("Refresh configuration")}
      </button>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      {success && (
        <p role="status" className="text-green-700">
          {success}
        </p>
      )}
      {directory && !directory.configured && (
        <div className="rounded border bg-amber-50 p-4">
          <p>
            {uiText(
              "Owner administration requires explicit institute ownership and manual owner capability setup.",
            )}
          </p>
          <code>{directory.setup_patch}</code>
        </div>
      )}
      {directory?.configured && (
        <>
          <label className="block">
            {uiText("Select person")}
            <select
              aria-label={uiText("Select person")}
              disabled={busy}
              value={target}
              onChange={(e) => select(e.target.value)}
              className="block w-full rounded border p-2"
            >
              <option value="">{uiText("Select person")}</option>
              {directory.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} (#{u.id})
                </option>
              ))}
            </select>
          </label>
          {view && (
            <>
              {!view.can_edit && (
                <p role="status" className="text-amber-800">
                  {reasons[view.read_only_reason] || view.read_only_reason}
                </p>
              )}
              <p>
                {uiText(
                  "Inherited and implicit permissions remain effective when a direct grant is removed. No role access is silently copied into direct grants.",
                )}
              </p>
              {view.self_edit && view.can_edit && (
                <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  {uiText("Your own direct grants can be changed within the available permissions. Review and confirm each change before saving.")}
                </p>
              )}
              <div className="grid gap-2 md:grid-cols-2">
                {directory.permissions.map((p) => (
                  <div key={p.code}>
                    {view.critical_permissions?.includes(p.code) && (
                      <strong className="text-amber-800">
                        {uiText("Security-critical permission")}
                      </strong>
                    )}
                    <DirectPermissionChoice
                      permission={p}
                      selected={codes.includes(p.code)}
                      breakdown={view}
                      disabled={busy}
                      onToggle={(c) => {
                        setCodes((old) =>
                          old.includes(c)
                            ? old.filter((x) => x !== c)
                            : [...old, c],
                        );
                        setReviewed(false);
                        setConfirmation("");
                        setSuccess("");
                      }}
                    />
                  </div>
                ))}
              </div>
              <h3 className="font-bold">{uiText("Review access changes")}</h3>
              <ul>
                {changes.map((c) => (
                  <li key={c}>
                    {uiText(codes.includes(c) ? "Grant" : "Revoke")}:{" "}
                    <code>{c}</code>
                  </li>
                ))}
              </ul>
              <label className="block">
                {uiText("Reason for access change")}
                <textarea
                  aria-label={uiText("Reason for access change")}
                  disabled={busy || !view.can_edit}
                  value={reason}
                  maxLength={2000}
                  onChange={(e) => {
                    setReason(e.target.value);
                    setReviewed(false);
                  }}
                  className="block w-full rounded border p-2"
                />
              </label>
              {critical && (
                <label className="block">
                  {uiText("Type the exact confirmation for this person")}:{" "}
                  <code>{view.critical_confirmation}</code>
                  <input
                    aria-label={uiText("Critical access confirmation")}
                    disabled={busy}
                    autoComplete="off"
                    value={confirmation}
                    onChange={(e) => setConfirmation(e.target.value)}
                    className="block w-full rounded border p-2"
                  />
                </label>
              )}
              <label className="block">
                <input
                  type="checkbox"
                  disabled={busy || !view.can_edit || !changes.length}
                  checked={reviewed}
                  onChange={(e) => setReviewed(e.target.checked)}
                />{" "}
                {uiText(
                  "I reviewed these grants and revocations for the selected person.",
                )}
              </label>
              <button
                disabled={busy || !valid}
                onClick={save}
                className="rounded bg-blue-700 p-3 text-white disabled:opacity-50"
              >
                {uiText("Save owner access changes")}
              </button>
            </>
          )}
        </>
      )}
    </section>
  );
}
