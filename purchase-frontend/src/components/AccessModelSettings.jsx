import React, { useEffect, useRef, useState } from "react";
import api from "../api/axios";
import useUiTranslation from "../utils/useUiTranslation";

const emptyProposal = () => ({
  role_id: "",
  scope_type: "",
  scope_id: "",
  valid_from: "",
  valid_until: "",
  reason: "",
});
const assessmentLabels = {
  REVOKED: "Proposal revoked",
  SCOPE_CHANGED_REVIEW_REQUIRED: "Assignment scope changed; review required",
  USER_INACTIVE: "Account inactive",
  ROLE_CHANGED_REVIEW_REQUIRED: "Role capabilities changed; review required",
  CREATOR_AUTHORITY_CHANGED:
    "Proposing owner authority changed; review required",
  EXPIRED: "Proposed validity expired",
  FUTURE: "Proposed start is in the future",
  READY_FOR_SHADOW_REVIEW: "Ready for shadow review; not active",
};
export default function AccessModelSettings() {
  const uiText = useUiTranslation(),
    alive = useRef(false),
    sequence = useRef(0);
  const [directory, setDirectory] = useState(null),
    [target, setTarget] = useState(""),
    [view, setView] = useState(null);
  const [loading, setLoading] = useState(true),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [success, setSuccess] = useState("");
  const [profile, setProfile] = useState({
      job_title: "",
      profession: "",
      reason: "",
    }),
    [proposal, setProposal] = useState(emptyProposal),
    [revocation, setRevocation] = useState({ id: "", reason: "" });
  const applyView = (data) => {
    setView(data);
    setProfile({
      job_title: data.profile?.job_title || "",
      profession: data.profile?.profession || "",
      reason: "",
    });
    setProposal(emptyProposal());
    setRevocation({ id: "", reason: "" });
  };
  const loadDirectory = async () => {
    const seq = ++sequence.current;
    setLoading(true);
    setError("");
    setView(null);
    setTarget("");
    setSuccess("");
    try {
      const response = await api.get("/permissions/access-model");
      if (alive.current && seq === sequence.current)
        setDirectory(response.data);
    } catch (e) {
      if (alive.current && seq === sequence.current) {
        setDirectory(null);
        setError(
          e.response?.data?.message ||
            uiText("Unable to load personnel and role configuration."),
        );
      }
    } finally {
      if (alive.current && seq === sequence.current) setLoading(false);
    }
  };
  const selectUser = async (userId) => {
    const seq = ++sequence.current;
    setTarget(userId);
    setView(null);
    setError("");
    setSuccess("");
    setLoading(true);
    try {
      if (userId) {
        const response = await api.get(
          `/permissions/access-model/users/${userId}`,
        );
        if (alive.current && seq === sequence.current) applyView(response.data);
      }
    } catch (e) {
      if (alive.current && seq === sequence.current)
        setError(
          e.response?.data?.message ||
            uiText("Unable to load personnel and role configuration."),
        );
    } finally {
      if (alive.current && seq === sequence.current) setLoading(false);
    }
  };
  useEffect(() => {
    alive.current = true;
    loadDirectory();
    return () => {
      alive.current = false;
      sequence.current += 1;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const save = async (method, suffix, body) => {
    if (!view || saving) return;
    const seq = ++sequence.current;
    setSaving(true);
    setError("");
    setSuccess("");
    try {
      const response = await api[method](
        `/permissions/access-model/users/${target}/${suffix}`,
        { ...body, expected_version: view.version },
      );
      if (alive.current && seq === sequence.current) {
        applyView(response.data);
        setSuccess(
          uiText(
            response.data.changed
              ? "Personnel or role proposal saved. Live access is unchanged."
              : "No metadata change.",
          ),
        );
      }
    } catch (e) {
      if (alive.current && seq === sequence.current) {
        setView(null);
        setError(
          e.response?.data?.message ||
            uiText("Save failed. Refresh and review before trying again."),
        );
      }
    } finally {
      if (alive.current && seq === sequence.current) setSaving(false);
    }
  };
  const selectedRole = view?.roles.find(
    (r) => String(r.id) === proposal.role_id,
  );
  const availableRoles = view?.roles.filter(role => !role.blocked_reason) || [];
  const unavailableRoles = view?.roles.filter(role => role.blocked_reason) || [];
  const canEditProposal = Boolean(view?.can_propose && availableRoles.length);
  const scopeOptions =
    proposal.scope_type === "department"
      ? directory?.departments
      : directory?.warehouses;
  const validReason = (reason) =>
    reason.trim().length >= 10 && reason.trim().length <= 2000;
  const canSaveProposal = canEditProposal && selectedRole && !selectedRole.blocked_reason &&
    proposal.scope_type && (proposal.scope_type === "institute" || proposal.scope_id) &&
    proposal.valid_from && proposal.valid_until && validReason(proposal.reason);
  const label = "block text-sm font-semibold";
  const input = "mt-1 w-full rounded-lg border border-slate-300 p-2";
  return (
    <section
      className="space-y-5 rounded-xl border bg-white p-5 shadow-sm"
      aria-label={uiText("Personnel and access roles")}
    >
      <h2 className="text-xl font-bold">
        {uiText("Personnel and access roles")}
      </h2>
      <p role="status" className="rounded bg-amber-50 p-3 text-amber-900">
        {uiText(
          "Preparation only: role proposals do not change login, permissions, approvals or live access. Job title and profession grant no authority.",
        )}
      </p>
      <button
        type="button"
        onClick={loadDirectory}
        disabled={loading || saving}
        className="rounded border px-3 py-2"
      >
        {uiText("Refresh configuration")}
      </button>
      {loading ? (
        <p role="status">{uiText("Loading access metadata…")}</p>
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
      {directory && !directory.can_edit ? (
        <div className="space-y-2 rounded bg-amber-50 p-3">
          <p>
            {uiText(
              "An explicitly configured institute owner is required. Existing access-administrator bootstrap remains authoritative.",
            )}
          </p>
          <p>
            {uiText("Your user ID")}: {directory.user_id} ·{" "}
            {uiText("Institute ID")}: {directory.institute_id}
          </p>
          {!directory.installed ? (
            <>
              <p>{uiText("MANUAL DATABASE MIGRATION REQUIRED")}</p>
              <code className="block break-all">{directory.schema_patch}</code>
            </>
          ) : null}
          <p>
            {uiText(
              "Stable role codes must be registered manually after reviewing actual role IDs and duplicate names.",
            )}
          </p>
          <code className="block break-all">{directory.role_code_patch}</code>
        </div>
      ) : null}
      {directory?.can_edit ? (
        <>
          <label className={label}>
            {uiText("Select person")}
            <select
              className={input}
              value={target}
              disabled={loading || saving}
              onChange={(e) => selectUser(e.target.value)}
            >
              <option value="">{uiText("Select a user")}</option>
              {directory.users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name} (#{u.id})
                </option>
              ))}
            </select>
          </label>
          {directory.users.length === 500 ? (
            <p>
              {uiText("Directory is limited to the first 500 institute users.")}
            </p>
          ) : null}
          <p className="text-sm text-slate-600">
            {uiText(
              "Unmapped, protected or out-of-envelope roles cannot be proposed. Stable codes are SQL-reviewed; ordinary role names remain labels.",
            )}
          </p>
          <code className="block break-all text-xs">
            {directory.role_code_patch}
          </code>
        </>
      ) : null}
      {view ? (
        <>
          <div className="rounded bg-slate-50 p-3">
            <p>
              <strong>{view.user.name}</strong> ·{" "}
              {uiText("Current legacy role")}: {view.live_access.legacy_role}
            </p>
            {view.user.is_active === false ? (
              <p>
                {uiText(
                  "Account inactive; stored grants do not enable access.",
                )}
              </p>
            ) : null}
            <p>
              {uiText("Current effective permissions")}:{" "}
              {view.live_access.effective_permissions.length} ·{" "}
              {uiText("Direct permissions")}:{" "}
              {view.live_access.direct_permissions.length}
            </p>
            <p className="text-sm">
              {uiText(
                "Use the Permissions tab to review direct, inherited and implicit grants. Revoking a proposal does not revoke current access.",
              )}
            </p>
            <details>
              <summary>{uiText("Current live access evidence")}</summary>
              <pre className="overflow-auto whitespace-pre-wrap text-xs">
                {JSON.stringify(view.live_access, null, 2)}
              </pre>
            </details>
          </div>
          <form
            aria-label={uiText("Personnel profile")}
            onSubmit={(e) => {
              e.preventDefault();
              if (validReason(profile.reason)) save("put", "profile", profile);
            }}
            className="space-y-3 rounded border p-4"
          >
            <h3 className="font-bold">{uiText("Personnel profile")}</h3>
            <label className={label}>
              {uiText("Job title")}
              <input
                className={input}
                value={profile.job_title}
                maxLength={120}
                disabled={saving}
                onChange={(e) =>
                  setProfile({ ...profile, job_title: e.target.value })
                }
              />
            </label>
            <label className={label}>
              {uiText("Profession")}
              <input
                className={input}
                value={profile.profession}
                maxLength={120}
                disabled={saving}
                onChange={(e) =>
                  setProfile({ ...profile, profession: e.target.value })
                }
              />
            </label>
            <label className={label}>
              {uiText("Profile change reason")}
              <textarea
                className={input}
                required
                minLength={10}
                maxLength={2000}
                value={profile.reason}
                disabled={saving}
                onChange={(e) =>
                  setProfile({ ...profile, reason: e.target.value })
                }
              />
            </label>
            <button
              className="rounded bg-blue-700 px-3 py-2 text-white disabled:opacity-50"
              disabled={saving || !validReason(profile.reason)}
            >
              {uiText("Save personnel profile")}
            </button>
          </form>
          <div className="rounded border p-4">
            <h3 className="font-bold">{uiText("Organizational positions")}</h3>
            <p className="text-sm">
              {uiText(
                "Positions and acting delegations remain managed in Organization hierarchy; this page does not assign approval authority.",
              )}
            </p>
            <div className="my-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
              <a href="/admin/organization" className="text-blue-700 underline">{uiText("Open organization hierarchy")}</a>
              <a href="/admin/approval-policies" className="text-blue-700 underline">{uiText("Preview approval policies")}</a>
            </div>
            {view.positions_available ? (
              <ul>
                {view.positions.map((p) => (
                  <li key={p.id}>
                    {p.position_name} · {p.unit_name}
                  </li>
                ))}
              </ul>
            ) : (
              <p>
                {uiText(
                  "Organization position metadata is unavailable; no position is inferred.",
                )}
              </p>
            )}
          </div>
          <form
            aria-label={uiText("Propose access role")}
            onSubmit={(e) => {
              e.preventDefault();
              if (saving || !canSaveProposal) return;
              save("post", "proposals", {
                role_id: Number(proposal.role_id),
                scope:
                  proposal.scope_type === "institute"
                    ? { type: "institute" }
                    : {
                        type: proposal.scope_type,
                        id: Number(proposal.scope_id),
                      },
                valid_from: new Date(proposal.valid_from).toISOString(),
                valid_until: new Date(proposal.valid_until).toISOString(),
                reason: proposal.reason,
              });
            }}
            className="space-y-3 rounded border p-4"
          >
            <h3 className="font-bold">{uiText("Propose access role")}</h3>
            {!view.can_propose ? (
              <p>
                {uiText(
                  "Self, inactive and access-administrator accounts cannot receive role proposals here.",
                )}
              </p>
            ) : null}
            {view.can_propose && availableRoles.length === 0 && (
              <p role="status" className="rounded bg-amber-50 p-3 text-sm text-amber-900">
                {uiText("No roles are available for proposal under your reviewed authority. Use Organization hierarchy for job positions and Approval Policies to preview request routing.")}
              </p>
            )}
            {unavailableRoles.length > 0 && (
              <details className="text-sm">
                <summary className="cursor-pointer font-medium">{uiText("Why some access roles are unavailable")}</summary>
                <ul className="mt-2 list-inside list-disc">
                  {unavailableRoles.map(role => (
                    <li key={role.id}>
                      {role.name} · {role.blocked_reason === "STABLE_CODE_REQUIRED"
                        ? uiText("Stable code missing")
                        : uiText("Not available within reviewed authority")}
                    </li>
                  ))}
                </ul>
              </details>
            )}
            <label className={label}>
              {uiText("Access role")}
              <select
                className={input}
                required
                value={proposal.role_id}
                disabled={saving || !canEditProposal}
                onChange={(e) =>
                  setProposal({ ...proposal, role_id: e.target.value })
                }
              >
                <option value="">{uiText("Select a role")}</option>
                {availableRoles.map(role => (
                  <option key={role.id} value={role.id}>{role.name} · {role.code}</option>
                ))}
              </select>
            </label>
            {selectedRole ? (
              <div className="rounded bg-blue-50 p-2">
                <p>{uiText("Proposed role capabilities; no live grant")}</p>
                <ul>
                  {selectedRole.permissions.map((code) => (
                    <li key={code}>
                      <code>{code}</code>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            <label className={label}>
              {uiText("Assignment scope")}
              <select
                className={input}
                required
                value={proposal.scope_type}
                disabled={saving || !canEditProposal}
                onChange={(e) =>
                  setProposal({
                    ...proposal,
                    scope_type: e.target.value,
                    scope_id: "",
                  })
                }
              >
                <option value="">{uiText("Choose scope explicitly")}</option>
                <option value="institute">{uiText("Current institute")}</option>
                <option value="department">{uiText("Department")}</option>
                <option value="warehouse">{uiText("Warehouse")}</option>
              </select>
            </label>
            {proposal.scope_type && proposal.scope_type !== "institute" ? (
              <label className={label}>
                {uiText("Scoped department or warehouse")}
                <select
                  className={input}
                  required
                  value={proposal.scope_id}
                  disabled={saving || !canEditProposal}
                  onChange={(e) =>
                    setProposal({ ...proposal, scope_id: e.target.value })
                  }
                >
                  <option value="">{uiText("Select scope")}</option>
                  {(scopeOptions || []).map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} (#{s.id})
                    </option>
                  ))}
                </select>
              </label>
            ) : null}
            <label className={label}>
              {uiText("Valid from")}
              <input
                className={input}
                type="datetime-local"
                required
                value={proposal.valid_from}
                disabled={saving || !canEditProposal}
                onChange={(e) =>
                  setProposal({ ...proposal, valid_from: e.target.value })
                }
              />
            </label>
            <label className={label}>
              {uiText("Valid until")}
              <input
                className={input}
                type="datetime-local"
                required
                value={proposal.valid_until}
                disabled={saving || !canEditProposal}
                onChange={(e) =>
                  setProposal({ ...proposal, valid_until: e.target.value })
                }
              />
            </label>
            <p className="text-xs">
              {uiText(
                "Dates use your browser time zone and are sent as UTC. Validity is proposed, not historical execution evidence.",
              )}
            </p>
            <label className={label}>
              {uiText("Role proposal reason")}
              <textarea
                className={input}
                required
                minLength={10}
                maxLength={2000}
                value={proposal.reason}
                disabled={saving || !canEditProposal}
                onChange={(e) =>
                  setProposal({ ...proposal, reason: e.target.value })
                }
              />
            </label>
            <button
              className="rounded bg-purple-700 px-3 py-2 text-white disabled:opacity-50"
              disabled={saving || !canSaveProposal}
            >
              {uiText("Save role proposal")}
            </button>
          </form>
          <div className="space-y-3 rounded border p-4">
            <h3 className="font-bold">{uiText("Role proposal history")}</h3>
            <p>
              {uiText(
                "Each assignment retains its own scope. Permissions and scopes are never flattened across proposals.",
              )}
            </p>
            <ul className="space-y-3">
              {view.proposals.map((p) => (
                <li key={p.id} className="rounded bg-slate-50 p-3">
                  <strong>
                    {p.role_name} · {p.role_code}
                  </strong>
                  <p>
                    {uiText(
                      assessmentLabels[p.assessment] || "Review required",
                    )}{" "}
                    · {uiText("Live access effect")}: {uiText("None")}
                  </p>
                  <p>
                    {uiText("Assignment scope")}:{" "}
                    {p.department_id
                      ? uiText("Department") + " #" + p.department_id
                      : p.warehouse_id
                        ? uiText("Warehouse") + " #" + p.warehouse_id
                        : uiText("Current institute")}
                  </p>
                  <p>
                    {new Date(p.valid_from).toLocaleString()} →{" "}
                    {new Date(p.valid_until).toLocaleString()}
                  </p>
                  <p>{p.reason}</p>
                  {view.can_revoke && p.status === "PROPOSED" ? (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => setRevocation({ id: p.id, reason: "" })}
                      className="mt-2 rounded border px-3 py-1"
                    >
                      {uiText("Revoke proposal")}
                    </button>
                  ) : null}
                </li>
              ))}
            </ul>
            {revocation.id ? (
              <form
                aria-label={uiText("Revoke proposal")}
                className="space-y-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (validReason(revocation.reason))
                    save("post", `proposals/${revocation.id}/revoke`, {
                      reason: revocation.reason,
                    });
                }}
              >
                <label className={label}>
                  {uiText("Revocation reason")}
                  <textarea
                    className={input}
                    required
                    minLength={10}
                    maxLength={2000}
                    disabled={saving}
                    value={revocation.reason}
                    onChange={(e) =>
                      setRevocation({ ...revocation, reason: e.target.value })
                    }
                  />
                </label>
                <button
                  className="rounded bg-rose-700 px-3 py-2 text-white disabled:opacity-50"
                  disabled={saving || !validReason(revocation.reason)}
                >
                  {uiText("Confirm proposal revocation")}
                </button>
                <button
                  type="button"
                  disabled={saving}
                  className="ml-2 rounded border px-3 py-2"
                  onClick={() => setRevocation({ id: "", reason: "" })}
                >
                  {uiText("Cancel")}
                </button>
              </form>
            ) : null}
          </div>
        </>
      ) : null}
    </section>
  );
}
