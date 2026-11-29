# Permission management Phase1

This implements the first stage of the approved access-model roadmap on merged master `e642c15e`: accurate direct/inherited/effective permission editing and bounded, audited permission writes. It does not enable multiple roles, alter job titles, change approval routing, add denial semantics, change business qualifications or modify existing users/grants automatically.

## What changes in Management

Both the Permissions tab and the inline user editor use the same permission choice component. Checkboxes represent **direct grants only**. Each entry separately displays effective access, its inherited role and implicit administrator access. Unchecking a direct grant does not claim to remove a role grant. An inherited permission is never copied into a direct grant merely by saving an unchanged form.

A reason of10–2000 characters and a current review version are required. The API rejects old ambiguous effective-list writes, unknown/duplicate/malformed permissions, stale reviews and undelegated changes. Failed writes invalidate the local review until refresh. Obsolete user-load/save responses cannot replace a different user's editor state. Existing effective-access consumers still receive the compatibility `permissions` array; the canonical runtime permission resolver is unchanged.

## Administrative boundary and default state

`purchase-backend/config/permissionAdministrationPolicy.json` is a **source-controlled, checksum-bound** finite delegation policy. The checked-in administrator list is empty: authenticated same-institute permission managers may inspect access, but **no permission writes are enabled until an owner-reviewed delegation is configured**. This is intentional fail-closed activation, not a promise that merging immediately enables grant editing. No implicit SCM/admin role bootstrap or wildcard grantability is introduced.

Example structure only (these are synthetic IDs; do not use them as actual account assignments):

```json
{"schemaVersion":1,"administrators":[{"userId":1001,"instituteId":10,"grantablePermissions":["requests.view-all","stock-requests.create"]}]}
```

The actor must also be active, have a current `permissions.manage` grant under existing semantics and belong to the configured institute. A delegation permits granting specified capabilities; it does not give the actor those executable capabilities. The target must be another active user in that institute.

Protected capability families include access/role/user/organization administration, approval-policy/approval-authority administration, approval overrides/self-approval, financial capabilities, payment/voucher administration and request cross-scope overrides. A policy containing protected/unknown/duplicate entries is invalid and cannot enable writes. The currently supported list is deliberately conservative; adding a sensitive capability requires separate security/design review, not a wildcard or a fabricated permission code.

All implicit admins, users with effective `permissions.manage`, and configured access administrators are protected from edits through this API. Self-edits are forbidden. Consequently this path cannot remove a last access administrator, including concurrent attempts: it cannot remove **any** such administrator. Global administration, changing the delegation envelope through Management and removing protected administrative access are outside Phase1.

Targets with flattened foreign institute scopes or any other nonempty legacy scope families are read-only (`SCOPED_TARGET_REQUIRES_REVIEW`). Phase1 accepts only empty scopes or `institute_ids` containing the target's own institute. This prevents a newly granted capability from accidentally inheriting an unreviewed legacy cross-scope union. The later contextual/scoped multi-role resolver must address these accounts rather than flatten their permissions further.

## API contract

- `GET /api/permissions/users/:userId` reloads the actor and target, checks same-institute read authority and returns `contract_version:2`, compatibility `permissions`, `direct_permissions`, `inherited_permissions`, `implicit_permissions`, role `sources`, `data_scopes`, `version`, `can_edit`, `editable_permissions`, `read_only_reason`.
- `PUT` on the same existing route accepts **only** `contract_version:2`, `direct_permissions`, `expected_version`, `reason`. Old `permissions`/`permissionCodes` arrays fail400 with `DIRECT_GRANT_CONTRACT_REQUIRED`; they are never silently reinterpreted.
- `expected_version` is a content hash binding actor, target, actual grant sources, effective scopes, permission catalog and reviewed policy. It is concurrency evidence, not authority. The server independently reloads authorization and all eligibility checks on every write. Changed role membership/grants, actor state, scope, catalog or policy requires refresh.
- A legitimate no-op returns `changed:false`, creates no extra direct grants and emits no false change event. A second save with an obsolete changed review fails409 rather than replaying a stale replacement.
- Errors use the existing middleware:403 for authority/envelope failures,404 for unavailable or foreign targets,409 for stale review,400 for invalid body/reason,503 for invalid administration policy. No client-supplied actor, institute, effective permission set or `can_edit` is trusted.

Writes use the canonical transaction helper. All writers through this permission API share a transaction advisory lock, lock actor/target rows, role identity and grant/catalog evidence, and revalidate current state. Only direct differences are inserted/deleted; unrelated/protected grants are preserved. The existing audit service receives the same transaction client, before/after provenance, current institute, actor, reason and policy digest. Audit failure rolls back grants. No release receipt, attestation, inventory, financial record or approval is modified.

## One-time configuration and rollout

1. Review the administrative boundary and choose real active administrator IDs and their own institute IDs using the authorized management directory. No credentials or patient/business rows are needed. This task did not query live users.
2. Review an exact finite capability list. Verify that the current permission catalog contains those codes and the actor already has `permissions.manage`. Review targeted users' effective scopes and existing direct/inherited overlap; do not derive grantability from job title or copy all of an administrator's executable permissions.
3. Configure the policy through a reviewed code PR. Because this file is part of the locked application-source inventory, update its source attestation and aggregate/generated bindings through the established release-governance procedure with a new release reference. Do not edit the policy silently on a live server or bypass checksum enforcement. No SQL migration or runtime credential change is required.
4. Run unit, component, API/controller and disposable PostgreSQL tests, including explicit no-op, role inheritance, self/foreign/protected targets, stale/concurrent writes, revocation and audit failure. Validate the real designated administrator/user combination in the approved test environment before production deployment.
5. Ship matching backend and frontend through the existing reviewed owner-operated deployment process. Unconfigured writes stay disabled; no deployment or synchronization executor is enabled by this change.

The existing Roles CRUD, user assignment/deactivation and other management write paths remain as audited in PR121. This PR secures the permission API, **not every administrative mutation surface**. The existing user role-change path can still replace direct grants; organization/profile separation and those paths need their planned follow-up. Do not describe this as system-wide last-administrator protection, a complete IAM cutover or a fix for every role-based eligibility check.

## Recovery and rollback

Preserve audit and committed direct grants. If configuration is wrong, remove the delegation in a reviewed policy update to make writes read-only; that does not revoke ordinary application access. Backend/read model may remain active while a UI fix is prepared. Rolling the frontend back to an old client leaves its ambiguous writes rejected. Do not roll back to the old unrestricted effective-array writer as an emergency shortcut. A prior application mode must not re-enable an unsafe write or restore old grants over deliberate subsequent changes. No destructive database rollback is needed or authorized.

## Validation and release evidence

No database migration required. Tests use mocks or a loopback runner-created disposable PostgreSQL database, never hosted Supabase. The existing SCOP profile now includes permission-administration scenarios alongside the prior allocation, receipt/acceptance and legacy exception-closure cases. It does not certify a live production database.

Exact results, source-attestation differences, commit SHA and CI links are recorded in the PR. Historical SQL and classifications, SQL073's manual-only treatment, database contracts, approval live-routing and deployment/synchronization hard stops must remain unchanged. The audit inventory from PR121 remains a historical source snapshot, not a current runtime contract.

Initial validation before source-attestation authorization: full frontend584 tests/126 suites passed; ESLint and optimized production build passed. Backend2050 tests passed and10 existing release-governance/startup tests failed on the three pending bindings. The owner subsequently authorized that exact refresh; inventory verification now has zero findings. Final full-suite rerun and exact-head CI results are recorded in the PR. Disposable PostgreSQL passes13 new administration scenarios plus the prior11 legacy closure,34 SCOP and43 receipt/acceptance scenarios (101 total). The deployment/security/manual synchronization regression set passes105 tests with zero skips. Source credential scanning passes.

The owner explicitly authorized the three-source attestation refresh after reviewing its scope. The [attestation record](permission-management-source-attestation.json) preserves the old/new controller hash and two new source registrations. The aggregate changed from `4b5ed6c3f20c2d4e912a7c5e8bd95fca4eea9eb16b56e06928915e8fcd870c2d` to `23c51ac70586f35436641152fddfe5f51692c03978012d13ab5bd8d1525da256`. The existing approved offline generator rebound the operator bundle to `wici-permission-administration-2026-11-30-r1`, with the corresponding bundle checksum/byte count and reproducibility-test reference updated. Exact normalized byte comparison proves that only the source digest and release reference changed; all schema checks, SQL bodies, grants, prerequisites and the other104 locked artifacts remain unchanged. No SQL was executed. Permission writes remain read-only until the separately reviewed administrator delegation is configured.
