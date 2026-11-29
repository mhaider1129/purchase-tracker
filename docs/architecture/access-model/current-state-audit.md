# Access model: current-state audit

Status: source audit and proposed design, not an authorization cutover. Baseline: combined master `495f06c023b117c9b35a82d84b1cba0c945de680` (PR120 merged). Prepared 30 November 2026, Baghdad. No live database, account assignments or production behavior were inspected or changed.

## Conclusion

The requested separation is appropriate. Reuse existing permission codes, roles, user grants, scopes, organizational units/positions, approval snapshots and delegations. The main gap is that `users.role` still acts simultaneously as a single access bundle, business eligibility label, approver selector and displayed job identity. Adding several role names to a form alone would leave these competing authorities in place.

The first implementation should make Management's existing permission editor truthful and safe, before enabling multi-role assignment. The next phases can introduce descriptive job information and multiple explicitly scoped access assignments, then replace business role checks in reviewed modules. No bulk role replacement or live approval-policy activation belongs in this audit.

## What already exists

| Concern | Verified source | Existing behavior / limitation |
|---|---|---|
| Person identity | `sql/View_Supabase_SQL.sql:12`; `routes/users.js:53`; `middleware/authMiddleware.js:56` | One `users.role` string, institute, department, section, warehouse, active flag and medication flag. Export is contextual observed-state evidence, not a runnable migration or live certification. No separate profession/job-title fields in these sources. |
| Access bundles and grants | `utils/permissionService.js:340`; canonical contract relations `roles`, `role_permissions`, `permissions`, `user_permissions` | Direct grants unioned with the single role matched by trimmed, case-insensitive name. No user-to-multiple-role assignment relation is used by this resolver. |
| Scope | `utils/permissionService.js:365`; `user_data_scopes`, `role_data_scopes`, `data_scopes` | User and role scopes unioned by scope code. No binding between a particular role's permission and that role's scope tuple. |
| Current authentication | `middleware/authMiddleware.js:39-99` | Verifies token identity and reloads active user/grants; rejects unavailable authorization. Preserve this rather than trusting roles in JWT payloads. |
| Sensitive domain authority | `services/p2pAuthorization.js:50`; `services/contractAuthorizationService.js:35` | Reloads actor with `explicitGrants: true`, institute and transaction checks. Preserve explicit grants, canonical document ownership and business checks. |
| Structural responsibility | `sql/manual/014_organization_hierarchy.sql:144`; `services/organizationAuthorityService.js`; `docs/organization-structural-authority.md` | Existing effective-dated position holders, institute guards, vacant/ambiguous resolution. Position alone does not grant action permission. Do not create a parallel HOD table. |
| Approval evolution | `services/approvalPolicyEngine.js:1`; `services/approvalPolicyShadowService.js`; `services/approvalDelegationService.js` | Structural/capability resolution and shadow comparisons already exist. `LIVE_ROUTING_ENABLED` is **false**. These proposals must not be treated as enabled live routing. |
| Management / UI | `pages/Management.jsx:248,834-884`; `hooks/useAccessControl.js`; `controllers/uiAccessController.js` | User/role editing, direct grant writes and UI resource-to-permission mapping exist. Role CRUD does not itself provide role-bundle/scoped-assignment administration. UI visibility is not backend authority. |

Paths above are relative to `purchase-backend` unless prefixed `pages/` or `hooks/`, which are under `purchase-frontend/src`.

## Confirmed source findings

Priority is implementation order, not a claim of a demonstrated live exploit. Production users/grants and gateway reachability are unverified.

| ID / priority | Evidence and reproducible source scenario | Required correction |
|---|---|---|
| IAM-01 / P1 | `controllers/permissionsController.js:44` returns **effective** grants, but `:110-121` deletes/replaces **direct** grants only. Management loads that list (`Management.jsx:850-851`) then sends it back (`:879`). With role grant X, unchecking X does not remove effective X. Saving all checked inherited grants can copy them into direct grants, so removing the role later may leave X effective. | Separate direct/inherited/effective grants with provenance. Never copy inherited permissions into direct grants. Until individual-deny support exists, inherited entries must explain their source and cannot claim successful individual revocation. |
| IAM-02 / P1 | `permissionsController.js` checks `permissions.manage` but has no target institute predicate, bounded grantability check, self-escalation guard or transactional audit call. Unknown codes are rejected, but a known high-risk code can be selected. This is a global administrative surface in source, not a proven live unauthorized event. | Explicit global-vs-institute administrative authority, protected capability delegation, current actor/target locks, before/after audit and rollback on audit failure. Review existing global administrator use before introducing restrictions. |
| IAM-03 / P1 | `controllers/usersController.js:254-288` updates user assignment, section rows and then calls `applyDefaultRolePermissions(...replaceExisting:true)` through separate pool operations. The helper can delete direct grants (`utils/permissionService.js:468`). A label/role change may remove exceptions and failures can leave partial state. | Separate personnel/position edits from access changes. One audited transaction for deliberate access assignment changes; preserve grants not explicitly changed. No default-grant regeneration on job-title edits. |
| IAM-04 / P1 | `utils/permissionService.js:395` makes literal `admin` effective for all permission definitions unless `explicitGrants:true`; sensitive services intentionally opt out. Creating a new permission can therefore expand ordinary admin access. | Inventory both semantics, preserve financial protections and design explicit privileged/break-glass access. Do not casually apply admin wildcard semantics to financial services or remove them globally without a parity plan. |
| IAM-05 / P1 | `controllers/rolesController.js:55-72` renames `roles.name`; effective grant joins use that name against `users.role`. No corresponding user update occurs in that controller. A display rename can sever inheritance. | Stable role identifiers/codes; editable display names must not change authority. Freeze unsafe legacy rename during cutover or perform a reviewed atomic compatibility migration. |
| IAM-06 / P1 | `controllers/requests/createRequestController.js:578` requires `role=requester` plus medication flag. `:612` requires a technician name. `services/procurementAssignmentPolicy.js:26,143` requires a role from a hardcoded default map **and** the live procurement grant. A pharmacist or custom-role procurement operator cannot always use a function despite receiving its ordinary permission. | Replace business eligibility labels with separately configured, auditable qualifications/capabilities and proper institute/warehouse scope. Keep safety prerequisites; a generic request permission must not make everyone an eligible buyer or medication requester. |
| IAM-07 / P1 | `controllers/utils/getApproverIdByRole.js:3-13` has global role lookups with `LIMIT 1` and no institute predicate. The creation controller has additional role-specific resolvers (`:78-181`), while other paths are scoped. `policies/contractApprovalPolicy.js:23-38` falls back to reviewer role when no reviewer ID exists. | Migrate each resolver/decision path separately. Require unique scoped responsibility, current capability, policy and delegation; preserve existing route versions/snapshots. Do not replace assigned-approver checks with a broad `approvals.manage` check. |
| IAM-08 / P2 | `services/approvalPolicyShadowService.js:7` and `approvalPolicyService.js:60` discover capability holders via role permissions only; normal grants also include direct user permissions. | Reuse one provenance-aware eligibility resolver, deduplicate principals, enforce scope and ambiguity checks. Fix while still in shadow; no live activation implied. |
| IAM-09 / P2 | `Management.jsx:262,285`, `Navbar.js:179`, request/contract/technical reviewer consumers and server queries still mix roles with permissions. | Review reads, writes, candidate directories, notifications, exports and background jobs together. Preserve display-only references; do not mechanically replace every `role` token. |

## Boundaries to preserve

- `services/requestAuthorizationService.js` constrains request reads by institutes and relationships; `policies/requestPolicy.js` separately constrains transition scopes.
- `policies/approvalPolicy.js` checks assigned approver and includes a self-approval restriction/explicit exception. Not every call path was proved to use that policy. An application-wide segregation-of-duties certification is still required before enabling new combinations.
- Financial and contract services reload explicit grants, check linked document ownership and retain transaction/audit controls. Business eligibility, amount limits, technical acceptance and workflow state remain independent of a permission checkbox.
- Existing positions and delegations are authority evidence, not permission bundles or professional qualifications. Existing approval snapshots remain historical evidence and must not be rewritten when a position holder changes.
- User-list and management query scoping require review alongside grant administration (`routes/users.js` currently lists without an institute predicate after its permission check). No patient, commercial or authentication data is needed for this architecture audit.

## Discovery coverage and limitations

[role-dependency-inventory.json](role-dependency-inventory.json) records baseline SHA, SHA-256 per candidate file and all matching line numbers for a reproducible source-only triage inventory: 741 runtime source files scanned, 227 candidate files; 983 role-token lines, 285 role-literal-hint lines and 28 medication-flag lines. Counts overlap and **are not counts of vulnerabilities**. The inventory includes UI text, workflow role descriptors and non-authorization references. Dynamic aliases, stored functions, RLS expressions and external clients need separate review; no claim of exhaustive policy enforcement follows from a regex scan.

The schema export, canonical release contracts, manual organization SQL and current resolver were cross-checked as repository evidence. The actual production schema, role assignments, professional qualifications, outstanding approvals, permitted admin delegation and usage of implicit admin access remain unknown. Pending/unmerged PRs are not this baseline.

No application code, schema, grant, role, workflow flag or locked artifact changes are included. See [target-design.md](target-design.md) and [implementation-roadmap.md](implementation-roadmap.md).
