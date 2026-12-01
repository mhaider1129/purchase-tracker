# Explicit owner access administration

This update restores a deliberate frontend path for the institute owner to administer other users' direct business permissions. Job title, profession, SCM labels, role proposals and the number of personal permissions do not establish ownership. Existing ordinary delegation retains its finite envelope and protected-code denials.

## Identity and security boundary

Owner access requires all of: an active account in its current institute; current `permissions.manage`; an eligible existing `wici_access.owners` registration for that institute; and a **direct**, manually enabled `permissions.owner-administer` grant. Role-inherited or implicit admin possession of the new code is insufficient. The browser cannot register owners or enable this opt-in through this API. It is not a global or cross-institute administrator.

The owner console supports current catalog permission codes on eligible same-institute accounts, beyond the old two-code delegated envelope. Security-critical codes (administration, finance, approval authority/overrides, etc.) require exact per-target typed confirmation as well as a reason and version-bound review. The console does not alter clinical qualification, approval decisions, procurement/financial rows, organizational positions, roles or scope assignments. It does not bypass downstream maker/checker or workflow controls. Granting a capability is a consequential security decision: review its consumers before granting it.

Self edits, owner account edits, inactive accounts, implicit-admin targets and complex/foreign-scope targets remain read-only with specific reasons. `permissions.owner-administer` and `requests.cross-*` are never editable. Removing a direct grant does not remove inherited or implicit access; the UI preserves that distinction and never materializes inherited access into direct grants. No role proposal is activated.

All saves share the existing administration mutex and user/role/grant locks, reload current authority and scopes, reject stale versions, preserve unrelated grants, and commit before returning success. Before/after access, changed codes, reason, actor, institute, mode and critical-change metadata are written in the same transaction; audit failure rolls back. Retrying an already committed stale payload cannot repeat its mutation.

## Manual activation prerequisites

**MANUAL DATABASE MIGRATION REQUIRED**: `purchase-backend/sql/operator-configuration/owner-access-administration.sql`.

1. Review and merge the PR only after exact-commit CI succeeds. Deploy matching backend/frontend through the existing reviewed manual workflow. This task does not deploy or synchronize standalone repositories.
2. Independently confirm the intended Supabase project in its dashboard. Capture a backup/recovery point and the current owner, direct-grant and audit metadata. No production credentials or access are needed for local tests; no production data is copied.
3. Existing `permission-administration-schema.sql` and explicit owner bootstrap are prerequisites. **Do not replay** those installers or earlier migrations. Confirm the registered owner is active in the matching institute and already has a direct `permissions.manage` grant. This direct grant prevents legacy role renames from removing owner-console eligibility.
4. Review the new SQL patch. Fill `reviewed_user_id`, `reviewed_institute_id`, and an actual approval reason of10–2000characters. The user-supplied observation showed owner user1/institute1; these are a review reference, not a universal default. Defaults intentionally abort. No account is chosen by name, SCM title or first ID.
5. Execute the entire reviewed patch manually. It adds one capability catalog row and one direct capability grant for the explicitly reviewed existing owner, plus an operator-attributed audit. It does not populate business role permissions, change the existing two-code owner delegation, overwrite mappings, create receipts, attestations or roles, or execute SQL069–073. Identical existing opt-in is preserved without duplicate audit.
6. Sign in/refresh the current user and open **Governance → Management → Owner access administration**. Select another eligible account, select/deselect direct grants, inspect inheritance and the exact change list, enter a reason and confirm the review. For critical changes type the displayed `CHANGE ACCESS FOR USER <ID>` phrase exactly. Save, then independently reload and verify effective access for the affected user. A hidden/disabled button is not relied on for authorization.
7. Test first with an ordinary same-institute user. Owner authority should allow business changes beyond the original two-code envelope. Confirm self/owner/foreign/inactive protections and critical-confirmation failures before granting sensitive access. Complete browser/UAT acceptance on the actual deployment separately; synthetic fixtures are not live certification.

### Read-only preflight and postflight

```sql
SELECT o.user_id,o.institute_id,u.is_active,
 EXISTS(SELECT 1 FROM public.user_permissions up JOIN public.permissions p ON p.id=up.permission_id
        WHERE up.user_id=u.id AND p.code='permissions.manage') AS direct_permission_manager,
 EXISTS(SELECT 1 FROM public.user_permissions up JOIN public.permissions p ON p.id=up.permission_id
        WHERE up.user_id=u.id AND p.code='permissions.owner-administer') AS owner_console_enabled
FROM wici_access.owners o JOIN public.users u ON u.id=o.user_id
ORDER BY o.user_id;

SELECT action,actor_id,target_id,created_at
FROM public.audit_logs
WHERE action IN ('OWNER_ADMINISTRATION_ENABLED','OWNER_DIRECT_PERMISSIONS_CHANGED')
ORDER BY id DESC LIMIT 30;
```

The SQL operator audit has actor_id NULL and actual databaseOperator, not a fabricated application-user action. App mutations use the authenticated actor. Do not paste credentials, password hashes or business/patient rows as diagnostics.

## Owner retention, recovery and remaining limits

The owner console cannot add/delete owners, modify the opt-in, remove its own grants or edit another registered owner. Both user-deactivation entry points now use the same institute-bounded transaction, prohibit self-deactivation and reject registered owners. Legacy user assignment rejects owner identity changes under the shared lock. Thus these UI writers cannot remove the last owner. Owner succession, institute transfer, disablement and account recovery remain privileged manual operations with independent review, never an inferred promotion or automatic last-owner override. The existing owner metadata FK also restricts deletion.

If a new backend fails, preserve the current service and metadata under the existing deployment rollback procedure. Stop using a failed editor and reload its snapshot; do not resend a stale payload. A committed grant is a real access change: reverse only reviewed changes with a fresh audited request, not an old blanket permission snapshot. The opt-in can be revoked manually under the same administration lock after reviewing owner continuity; retain capability catalog/audit history and existing grants. Database rollback is not automatically safe. Never drop populated tables or disable RLS/startup verification.

This PR does not claim comprehensive hardening of all legacy role CRUD, clinical eligibility or global IAM. It does not make multiple proposed roles live. Those require their separate consumer/approval/scope review. External database identity, privileges, hosted compatibility and browser/UAT remain operator evidence; local and CI evidence is synthetic only.

## Validation record

Exact commands, final test counts, source-attestation hashes, generated-bundle comparison and GitHub CI links are recorded in the PR. Historical SQL and existing operator-configuration files are preserved byte-for-byte; only generated recovery digest/reference bindings may change after reviewed source registration. SQL073 remains manual-only, no execution evidence is rewritten and all deployment/publishing hard stops remain unchanged.


### Local verification — 1 December 2026

- Complete backend:2102tests passed,249suites, zero failures/skips. The initial run exposed one pre-existing calendar-dependent supplier assertion at its December2026expiry boundary; its test clock is now pinned, with no supplier application-code change.
- Complete frontend:615tests passed,131suites, zero failures/skips. Owner workflow tests cover explicit review, exact critical confirmation, missing opt-in, self-edit reason, stale saves and unmount safety.
- Infrastructure/security/release regressions:577passed, zero failures/skips. Source integrity verifies110artifacts, highest numbered migration73, zero findings. Source credential scan1680files and optimized build scan both pass.
- Actual disposable PostgreSQL16 integration:150scenarios passed (10new owner+140existing). This includes opt-in preconditions/idempotence, independent database-operator audit identity, business grants/revocations beyond the old envelope, critical confirmation, self/owner/foreign denials, transactional audit rollback, concurrent stale writes and opt-in revocation. Containers are created/removed by the existing guarded runner; no hosted database is used.
- Frontend lint and optimized build passed; English/Arabic key parity and source audit report zero missing interface messages. Browser/UAT on a real deployed host was not performed.
- Source-registration evidence: `docs/operations/owner-administration-source-registration.json`. Four changed application hashes and two new sources are registered, plus one new manual SQL artifact. All108other original artifact entries/hashes remain unchanged. Recovery bundle differences are limited to the exact application-digest and release-reference substitutions; SQL bodies, grants, prerequisites and canonical contracts remain byte-identical. No execution receipt or attestation is synthesized.
