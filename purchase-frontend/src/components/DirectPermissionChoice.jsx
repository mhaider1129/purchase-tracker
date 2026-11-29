import React from "react";
import useUiTranslation from "../utils/useUiTranslation";

export default function DirectPermissionChoice({
  permission,
  selected,
  breakdown,
  disabled,
  onToggle,
  className = "",
}) {
  const uiText = useUiTranslation();
  const inherited = breakdown?.inherited_permissions?.includes(permission.code);
  const implicit = breakdown?.implicit_permissions?.includes(permission.code);
  const effective = (breakdown?.permissions || []).includes(permission.code);
  const proposedEffective = selected || inherited || implicit;
  const sources = (breakdown?.sources || [])
    .filter((s) => s.code === permission.code)
    .map((s) => s.role_name);
  const editable =
    breakdown?.can_edit &&
    breakdown.editable_permissions?.includes(permission.code);
  return (
    <label
      className={`flex items-start gap-3 rounded border border-gray-200 bg-gray-50 p-3 ${className}`}
    >
      <input
        type="checkbox"
        aria-label={permission.name}
        checked={selected}
        onChange={() => {
          if (!disabled && editable) onToggle(permission.code);
        }}
        disabled={disabled || !editable}
        className="mt-1 h-4 w-4"
      />
      <div>
        <div className="text-sm font-semibold text-gray-800">
          {permission.name}
        </div>
        <p className="text-xs text-gray-600">{permission.description}</p>
        <p className="text-xs text-gray-500">{permission.code}</p>
        <p className="text-xs">
          {uiText("Direct grant")}: {uiText(selected ? "Yes" : "No")} ·{" "}
          {uiText("Effective access")}: {uiText(effective ? "Yes" : "No")}
        </p>
        {effective !== proposedEffective ? (
          <p className="text-xs text-amber-800">
            {uiText("Effective access after save")}:{" "}
            {uiText(proposedEffective ? "Yes" : "No")}
          </p>
        ) : null}
        {inherited ? (
          <p className="text-xs text-blue-800">
            {uiText("Inherited from role")}: {sources.join(", ")}.{" "}
            {uiText(
              "Removing a direct grant does not remove role-inherited access.",
            )}
          </p>
        ) : null}
        {implicit ? (
          <p className="text-xs text-amber-800">
            {uiText("Implicit administrator access; not an individual grant.")}
          </p>
        ) : null}
        {!editable ? (
          <p className="text-xs text-gray-600">
            {uiText("Read only: outside your delegated editing authority.")}
          </p>
        ) : null}
      </div>
    </label>
  );
}
