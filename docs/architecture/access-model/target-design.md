# Proposed personnel, responsibility and access model

Status: design for staged review; nothing here is an enabled runtime policy. Reuse the current application and Management design system. No replacement identity provider or requisition/approval system is proposed.

## Independent concepts

| Concept | Canonical home / proposed extension | Meaning |
|---|---|---|
| Person and login | Existing `users`; additive personnel profile fields in a later migration | Name/login/active account plus descriptive job title and profession. A Doctor or Pharmacist label grants nothing. Do not repurpose `users.role` as job title during compatibility. |
| Organizational context | Existing institutes, departments, sections, warehouse memberships/assignments and organization units | Where the person works; not an authorization grant. Validate related institute identities server-side. |
| Structural responsibility | Existing `organization_positions` and effective-dated delegations | HOD, section head, executive owner, acting holder. Do not duplicate these in a second responsibility table. |
| Business qualification | Governed eligibility/capability and, when policy requires it, verified time-bounded qualification evidence | Eligibility to buy, request medications, inspect devices or act as a financial checker. Profession text alone is insufficient; capabilities do not bypass credential/clinical policy. |
| Access role | Reuse `roles` and `role_permissions`; add stable code/identity and later user-role assignments | A reusable collection of actions, not a professional title or workflow assignment. One user may have multiple roles. |
| Individual exception | Existing direct grants with provenance; later separately modeled deny/expiry records if individual inherited revocation is required | Explicit, reviewed additions or denials. A deny is not represented by deleting an inherited grant's checkbox. |
| Scope | Existing scope vocabulary; extend assignment-to-resource binding | The records on which each grant applies. Scope does not independently grant an action. |
| Workflow assignment | Existing requests, approvals, route snapshots, procurement assignments, contract steps | Which person acts on a specific case; access role alone is insufficient to act for another assigned user. |

Later additive database work should introduce a `user_role_assignments` relation referencing existing role IDs, with institute, reviewed scope binding, validity interval, grantor/reason and revocation/history metadata. Add a role code with reviewed case/duplicate handling rather than relying on mutable names. Exact SQL and backfill decisions belong in the implementation PR after a read-only collision/orphan inventory. No automatic inferred backfill from profession or HOD names.

## Authorization decision

A command requires an active authenticated account, an effective explicit action grant, a matching resource scope, any required business eligibility, an allowed workflow state/assignment, and segregation-of-duties checks. A structural approval also requires the uniquely resolved current responsibility/delegation and the policy's approval capability. Missing or ambiguous authority fails closed.

Bind capability and scope to the **same grant/assignment**. Do not flatten several roles into an unqualified permission union and independent institute/department unions. For example, procurement-manage in Institute A plus read-only finance in Institute B must not yield procurement-manage in B. Scope validation must verify department/section/warehouse ancestry and resource ownership. Some domains, including current finance, do not permit cross-institute commands at all; keep that boundary unless separately reviewed.

The UI may receive effective permission summaries for navigation, but backend decisions must evaluate matching scoped grants and current resource context. The current `hasPermission(code)` remains a compatibility presence check only during migration, not proof of scope. Legacy actors must not be enriched with unioned multi-role scope until each consumer is upgraded or a conservative compatibility projection is proved safe.

An explicit active deny, if introduced, wins over ordinary role and direct allows for its capability/resource scope. No implicit wildcard or role name bypass. Protected administrator/break-glass behavior must be separately approved and audited; do not silently override a deny with `admin`. Until this is implemented, show inherited entries as inherited and explain that individual revocation requires changing the assignment/bundle. Never imply deletion of a direct grant can remove inheritance.

Use authoritative current DB state for sensitive writes. Access updates lock actor/target/affected grants, enforce expected version and membership validity, and commit audit plus mutation atomically. A failed audit must roll back. Revalidation at transaction boundaries should handle revocation races without relying on long-lived JWT permission claims. Background jobs, sockets and download endpoints must follow the same revocation rules; define and test their invalidation/refresh behavior before activating multi-role access.

## Management experience

Use the existing Users, Roles, Permissions, Interface Access and Organization screens, with clearer sections:

1. **Personnel:** job title, profession and organizational home. Explain that editing these does not grant access.
2. **Responsibilities:** current positions, acting assignments, validity and vacancies from the canonical organization/delegation services.
3. **Access assignments:** several access roles, each with its scope and expiry. Show scope inheritance explicitly; no default “all institutes”.
4. **Effective access:** searchable actions with sources, applicable scope, validity and any deny. Provide “Why does this user have access?” and “Why is this action blocked?” without exposing sensitive record contents.
5. **Direct exceptions:** reviewed grants/denials separate from inherited role entries. Explain the impact before save; do not copy inherited permissions to direct grants.
6. **Review and history:** expected version, before/after effective differences, grantor, reason, scope, expiry and audit history. Display whether a change affects existing approval eligibility, without reassigning approvals automatically.

Use Arabic/English labels and stable internal codes, keyboard-accessible controls and mobile-friendly forms. Navigation, forms and candidate directories use server-approved capabilities/scopes rather than job-title strings. Menu mapping cannot make a backend operation legal.

Do not let access administrators create arbitrary executable permission codes or change protected workflow policies simply through a text field. Permission definitions remain reviewed release/catalog requirements. Prefer archive to destructive role deletion; a renamed display label must preserve role ID, assignments and audit history.

## Administrative authority and safeguards

Treat permission administration as a privileged business function with explicit scope and a bounded delegation envelope. Possessing a permission is not, by itself, permission to grant it. Nor is a grantable envelope automatically executable authority. Define both in reviewed policy.

Reject self-escalation, grantability expansion, unauthorized cross-institute edits, targets outside managed units, expired authority, unknown capabilities and protected combinations. Prevent removal of the last valid administrative recovery path; concurrent removals must serialize. A global access administrator, institute access administrator, organization manager and job-profile editor need not be the same person. Any initial trusted/global administrator configuration requires owner review, not inference from an existing title.

High-risk access (payment approval, ledger posting, mismatch overrides, access administration, self-approval exceptions) needs independent approval and an auditable reason under a configured policy. Preserve current prohibitions while that policy is designed; do not enable every combination just because a user can hold several roles. A requester/procurement operator may create requests and buy eligible assigned requests, but may not approve their own request or perform a prohibited maker/checker pair. Legitimate request ownership and assigned approver evidence remain necessary.

Professional eligibility expiry and access expiry are separate. A doctor assigned HOD responsibility needs the matching scoped approval capability; a pharmacist assigned procurement access needs procurement eligibility and valid assignment scope. Changing either person's job-title text cannot grant/revoke access or silently reroute an already-issued approval.

## Example acceptance cases

| Person / assignments | Allowed | Still denied |
|---|---|---|
| Pharmacist, Requester + Procurement Operator, Institute A | Create eligible requests; buy within assigned procurement scope | Prohibited self-approval, Institute B procurement, finance posting without explicit grant |
| Doctor, department-head position + scoped department approval capability | Decide the assigned department approval under policy | Other departments, unassigned steps, title-only approval after position/capability expiry |
| Procurement Operator A + Finance Viewer B | Procurement in A; financial read in B if that domain permits it | Procurement in B from scope-union leakage |
| User with role grant X and no direct X | Effective access shows role provenance | UI claiming unchecked direct X revoked inherited X |
| User with individual denial X (future deny support) | Unrelated permitted actions | X despite inherited allow, including stale sessions/workers |
| Institute access administrator | Grant approved capabilities within delegated scope | Self-escalation, protected capabilities, foreign targets, changing the delegation envelope |

## Approval and domain integration

Reuse the existing shadow engine and organization/delegation resolution. Align capability discovery with the effective resolver (direct as well as role grants), scope and eligibility; deduplicate by principal without collapsing semantically different attestations. Require exactly one eligible principal or an explicitly configured queue policy. No `LIMIT 1` authority selection across institutes.

Existing live approval rules/snapshots remain authoritative until a separately reviewed cutover. Keep `LIVE_ROUTING_ENABLED=false` throughout this foundation. Preserve approval timing, recipients, reminders, escalation, requester receipt acknowledgment, contract approver identity and audit attribution. Do not rewrite existing approvals or backdate delegations when access changes.

Procurement, warehouse, inventory, contracts, finance, reporting, attachments, AI tools and integrations must be migrated module by module; a broad central permission change is not sufficient. No workflow completion, posting, quantity or financial-integrity guard is removed.
