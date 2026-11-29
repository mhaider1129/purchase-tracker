import React, { useEffect, useRef, useState } from "react";
import api from "../api/axios";
import useUiTranslation from "../utils/useUiTranslation";

export default function PermissionDelegationSettings() {
  const uiText = useUiTranslation(),
    alive = useRef(true),
    sequence = useRef(0);
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false);
  const [target, setTarget] = useState(""),
    [codes, setCodes] = useState([]),
    [active, setActive] = useState(true),
    [reason, setReason] = useState(""),
    [success, setSuccess] = useState("");
  const load = async () => {
    const seq = ++sequence.current;
    setLoading(true);
    setError("");
    try {
      const r = await api.get("/permissions/administration");
      if (alive.current && seq === sequence.current) setData(r.data);
    } catch (e) {
      if (alive.current && seq === sequence.current) {
        setData(null);
        setError(
          e.response?.data?.message ||
            uiText("Unable to load access configuration."),
        );
      }
    } finally {
      if (alive.current && seq === sequence.current) setLoading(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    load();
    return () => {
      alive.current = false;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const select = (id) => {
    setTarget(id);
    const existing = data?.delegations?.find((d) => String(d.user_id) === id);
    setCodes(existing?.grantable_permissions || []);
    setActive(existing?.active ?? true);
    setReason("");
    setSuccess("");
  };
  const save = async () => {
    if (
      !data?.can_configure ||
      !target ||
      saving ||
      reason.trim().length < 10 ||
      reason.trim().length > 2000 ||
      (active && !codes.length)
    )
      return;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const r = await api.put(`/permissions/administration/${target}`, {
        active,
        grantable_permissions: active ? codes : [],
        expected_version: data.version,
        reason: reason.trim(),
      });
      if (alive.current) {
        setData(r.data);
        const saved = r.data.delegations.find(
          (d) => String(d.user_id) === target,
        );
        setCodes(saved?.grantable_permissions || []);
        setActive(saved?.active ?? false);
        setReason("");
        setSuccess(uiText("Access administrator configuration saved."));
      }
    } catch (e) {
      if (alive.current) {
        setData(null);
        setError(
          e.response?.data?.message ||
            uiText(
              "Configuration changed or could not be saved. Refresh before trying again.",
            ),
        );
      }
    } finally {
      if (alive.current) setSaving(false);
    }
  };
  const choices = [
    ...(data?.users || []),
    ...(data?.delegations || [])
      .filter((d) => !data?.users?.some((u) => u.id === d.user_id))
      .map((d) => ({ id: d.user_id, name: d.name })),
  ];
  const outside = codes.filter(
    (c) => !data?.permissions?.some((p) => p.code === c),
  );
  const protectedTarget =
    !target ||
    Number(target) === data?.user_id ||
    data?.owners?.some((o) => String(o.user_id) === target);
  return (
    <section
      className="space-y-4 rounded-xl border bg-white p-5 shadow-sm"
      aria-label={uiText("Access administrators")}
    >
      <h2 className="text-xl font-semibold">
        {uiText("Access administrators")}
      </h2>
      <p>
        {uiText(
          "Choose who may edit direct permissions and the exact permissions they may grant or remove. This does not grant business permissions or change roles.",
        )}
      </p>
      <button
        type="button"
        onClick={load}
        disabled={loading || saving}
        className="rounded border px-3 py-2"
      >
        {uiText("Refresh configuration")}
      </button>
      {loading ? (
        <p role="status">{uiText("Loading access configuration…")}</p>
      ) : null}
      {error ? (
        <p role="alert" className="rounded bg-red-50 p-3 text-red-800">
          {error}
        </p>
      ) : null}
      {success ? (
        <p role="status" className="rounded bg-green-50 p-3 text-green-800">
          {success}
        </p>
      ) : null}
      {data && !data.can_configure ? (
        <div className="space-y-2 rounded bg-amber-50 p-3 text-amber-900">
          <p>
            {uiText(
              "Only an explicitly bootstrapped institute owner may configure access administrators. A role name or permissions.manage alone is insufficient.",
            )}
          </p>
          <p>
            {uiText("Your user ID")}: {data.user_id} · {uiText("Institute ID")}:{" "}
            {data.institute_id}
          </p>
          {!data.installed ? (
            <p>
              {uiText("MANUAL DATABASE MIGRATION REQUIRED")}:{" "}
              <code>{data.schema_patch}</code>
            </p>
          ) : null}
          <p>
            {uiText(
              "First-owner bootstrap requires reviewed user and institute IDs and a finite permission list.",
            )}
          </p>
          <code className="block break-all">{data.bootstrap_patch}</code>
          <p>
            {uiText(
              "The application does not run these SQL scripts. Confirm the intended Supabase project before manual execution.",
            )}
          </p>
        </div>
      ) : null}
      {data?.can_configure ? (
        <>
          <div className="rounded bg-blue-50 p-3">
            <h3 className="font-semibold">{uiText("Protected owners")}</h3>
            <ul>
              {data.owners.map((o) => (
                <li key={o.user_id}>
                  {o.name} (#{o.user_id}) —{" "}
                  {uiText(o.eligible ? "Active" : "Inactive")}:{" "}
                  {o.grantable_permissions.join(", ")}
                </li>
              ))}
            </ul>
            <p>
              {uiText(
                "Owner membership and its permission envelope cannot be expanded or removed from this page.",
              )}
            </p>
          </div>
          <label className="block">
            {uiText("Permission administrator")}
            <select
              aria-label={uiText("Permission administrator")}
              value={target}
              disabled={saving}
              onChange={(e) => select(e.target.value)}
              className="mt-1 block w-full rounded border p-2"
            >
              <option value="">{uiText("Select user")}</option>
              {choices.map((u) => (
                <option
                  key={u.id}
                  value={u.id}
                  disabled={
                    u.id === data.user_id ||
                    data.owners.some((o) => o.user_id === u.id)
                  }
                >
                  {u.name} (#{u.id})
                </option>
              ))}
            </select>
          </label>
          <p className="text-sm text-gray-600">
            {uiText(
              "Candidates must already have permissions.manage. This page never grants that broad capability automatically.",
            )}
          </p>
          {target ? (
            <>
              <label className="flex gap-2">
                <input
                  type="checkbox"
                  checked={active}
                  onChange={(e) => setActive(e.target.checked)}
                  disabled={saving || protectedTarget}
                />
                {uiText("Delegation active")}
              </label>
              <p>
                {uiText(
                  "Revoking delegation stops future permission edits; existing business permissions remain unchanged.",
                )}
              </p>
              {outside.length ? (
                <div className="rounded bg-amber-50 p-3">
                  <p>
                    {uiText("Existing permissions outside your envelope")}:{" "}
                    {outside.join(", ")}
                  </p>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() =>
                      setCodes((old) =>
                        old.filter((c) =>
                          data.permissions.some((p) => p.code === c),
                        ),
                      )
                    }
                  >
                    {uiText(
                      "Replace with the selected permissions within my envelope",
                    )}
                  </button>
                </div>
              ) : null}
              <fieldset
                disabled={saving || !active || protectedTarget}
                className="grid gap-2 md:grid-cols-2"
              >
                <legend className="font-semibold">
                  {uiText(
                    "Grantable permissions within your reviewed envelope",
                  )}
                </legend>
                {data.permissions.map((p) => (
                  <label key={p.code} className="flex gap-2 rounded border p-3">
                    <input
                      type="checkbox"
                      aria-label={p.name}
                      checked={codes.includes(p.code)}
                      onChange={(e) =>
                        setCodes((old) =>
                          e.target.checked
                            ? [...old, p.code]
                            : old.filter((c) => c !== p.code),
                        )
                      }
                    />
                    <span>
                      {p.name}
                      <small className="block text-gray-500">{p.code}</small>
                    </span>
                  </label>
                ))}
              </fieldset>
              <label className="block">
                {uiText("Reason for configuration change")}
                <textarea
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  maxLength={2000}
                  disabled={saving || protectedTarget}
                  className="block w-full rounded border p-2"
                />
              </label>
              <p className="text-sm">
                {uiText(
                  "Enter 10 to 2000 characters before saving. Review the selected user and permission scope.",
                )}
              </p>
              <button
                type="button"
                onClick={save}
                disabled={
                  saving ||
                  protectedTarget ||
                  reason.trim().length < 10 ||
                  (active && !codes.length)
                }
                className="rounded bg-blue-700 px-4 py-2 text-white disabled:bg-gray-400"
              >
                {uiText("Save administrator delegation")}
              </button>
            </>
          ) : null}
          <h3 className="font-semibold">{uiText("Current delegations")}</h3>
          <div className="overflow-x-auto">
            <table className="w-full text-left">
              <thead>
                <tr>
                  <th>{uiText("User")}</th>
                  <th>{uiText("Status")}</th>
                  <th>{uiText("Grantable permissions")}</th>
                </tr>
              </thead>
              <tbody>
                {data.delegations.map((d) => (
                  <tr key={d.user_id}>
                    <td>
                      {d.name} (#{d.user_id})
                    </td>
                    <td>{uiText(d.eligible ? "Active" : "Inactive")}</td>
                    <td>{d.grantable_permissions.join(", ")}</td>
                    <td>
                      <button
                        type="button"
                        disabled={saving}
                        onClick={() => select(String(d.user_id))}
                        className="text-blue-700 underline"
                      >
                        {uiText("Review delegation")}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <h3 className="font-semibold">
            {uiText("Recent configuration changes")}
          </h3>
          <ul className="space-y-2">
            {(data.audit || []).map((entry, index) => (
              <li key={index} className="rounded border p-3 text-sm">
                <span>
                  {entry.created_at} ·{" "}
                  {entry.actor_id == null
                    ? uiText("Manual SQL operator")
                    : "#" + entry.actor_id}{" "}
                  → #{entry.target_id}
                </span>
                <p>{entry.description}</p>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </section>
  );
}
