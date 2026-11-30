# Database-backed permission administrator configuration

## What this adds

Frontend: **Governance → Management → Access administrators**. Existing permission managers can open the tab. It shows installation/bootstrap instructions until an explicitly configured owner is recognized. Owners can review their immutable permission envelope, select an eligible same-institute manager, select a subset of grantable permissions, activate/revoke delegation, give a reason, and review recent configuration audits.

**Permissions** remains the separate tab for editing ordinary users' direct grants. This page configures who may use that editor and what they may change. It does not add multiple user roles, job titles, new business permissions or automatic `permissions.manage` grants. A delegate must already have that existing capability; candidates are scoped to the current institute. Root owner identity is explicit SQL bootstrap, never inferred from SCM/Admin/doctor/HOD or the first matching account.

The checked-in Phase1 policy file remains an unmodified fallback only when the optional schema is absent. When the schema exists, database configuration is authoritative; malformed or partial schema fails closed without falling back to the file. Removing a delegation stops future direct-permission edits while retaining ordinary business grants and audit history. Existing legacy Roles/User-assignment surfaces remain outside this feature; this is not a complete IAM cutover.

## Manual SQL Editor execution order

**MANUAL DATABASE MIGRATION REQUIRED.** No script was executed against Supabase. Review and test in the intended Development project first. Verify the dashboard project URL independently; a literal project reminder or `current_database()` cannot prove a Supabase project reference. Take an approved backup/export of schema, users/roles/grants, and audit/configuration metadata; verify recovery access before proceeding. Use a privileged SQL Editor role, not an application or browser connection. Never disable RLS to make bootstrap work.

1. Inspect these metadata results privately; do not share passwords, tokens or patient/business rows:

   ```sql
   SELECT current_user, current_database(), version();
   SELECT rolname,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user;
   SELECT id,name,institute_id,is_active FROM public.users WHERE is_active ORDER BY institute_id,name;
   SELECT code,name FROM public.permissions ORDER BY code;
   ```

2. Review and paste **`purchase-backend/sql/operator-configuration/permission-administration-schema.sql`** into SQL Editor. It creates only `wici_access` with four normalized configuration tables, two invoker functions, RLS, identity triggers and explicit private ACLs. It has short lock/statement timeouts. It does not alter canonical public tables, permissions, roles, historical SQL, financial/inventory records, release receipts or attestations. A new FK may briefly lock a referenced metadata table; lock timeout aborts rather than waiting indefinitely.
3. Check the postflight queries below. Do not add this private schema to Supabase's exposed schemas, create browser policies, or grant browser access. If it already exists, the installer intentionally aborts instead of overwriting existing configuration; inspect it rather than replaying or dropping it.
4. Open **`purchase-backend/sql/operator-configuration/permission-administration-bootstrap.sql`**. Replace the deliberately empty parameters with reviewed values:

   ```sql
   owner_user_id integer := NULL;      -- actual active application user ID
   owner_institute_id integer := NULL; -- that user's actual institute ID
   allowed_codes text[] := ARRAY[]::text[]; -- finite, explicitly reviewed codes
   operator_reason text := '';        -- 10–2000 characters
   ```

   Example list syntax is `ARRAY['requests.view-all','stock-requests.create']::text[]`; this is an example, not an instruction to select every capability. The private `is_delegable` function rejects administrative, financial/approval-override and cross-scope capability families. Unknown/duplicate/null lists fail. Owner bootstrap requires the active selected account to have existing `permissions.manage` under current semantics and the correct institute. It never inserts a user or grants that broad capability. The database operator must have sufficient SQL authority including bypassing forced RLS (normally the privileged SQL Editor role); otherwise stop and obtain authorized database administration, not an RLS exception.
5. Paste the reviewed bootstrap SQL into the same intended project. It atomically adds the explicit owner and finite envelope and a current audit event. Existing owners cannot be silently overwritten. The audit identifies the manual SQL operator and uses `actor_id=NULL`; it does not claim an application user performed the SQL or fabricate earlier approvals/execution evidence.
6. Deploy the matching reviewed frontend/backend after tests and release-source registration pass, using the existing owner-operated process. Then sign in/refresh and open **Governance → Management → Access administrators**. The page also displays your current user/institute IDs during setup; verify those against the intended project's metadata, not against a different project's login.
7. Owners remain read-only in the page. Choose another existing permission manager in the same institute, select only needed codes from the owner's reviewed envelope and save with a reason. The owner can already administer ordinary direct grants within its bootstrapped envelope; it cannot use the editor to change its own business permissions or other protected administrator accounts. Further root owners or envelope expansion need a separately reviewed privileged SQL change and audit, not a self-service checkbox.

If a transaction aborts, issue `ROLLBACK` in that SQL Editor session before retrying the corrected script. Nothing should be replayed from migrations069–073. These operator configuration patches are separately classified `manual_configuration_migration`, cannot enter default or explicitly requested automatic release plans, and create no release-ledger receipts or attestations. SQL073 stays manual recovery only. The historical highest numbered migration remains 73.

## Postflight evidence

```sql
SELECT n.nspname,c.relname,c.relrowsecurity,c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='wici_access' AND c.relkind='r' ORDER BY c.relname;
-- Exactly four tables, all RLS enabled AND forced.
SELECT tablename,policyname,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='wici_access' ORDER BY tablename;
-- Only purchase_backend read policies on owners/owner_grants and backend
-- write policies on delegations/delegation_grants, when that role exists.
SELECT o.user_id,u.name,o.institute_id,array_agg(g.permission_code ORDER BY g.permission_code) AS reviewed_envelope
FROM wici_access.owners o JOIN public.users u ON u.id=o.user_id
JOIN wici_access.owner_grants g ON g.user_id=o.user_id
GROUP BY o.user_id,u.name,o.institute_id;
SELECT d.user_id,d.institute_id,d.configured_by,d.active,d.revision
FROM wici_access.delegations d ORDER BY d.institute_id,d.user_id;
SELECT action,actor_id,target_id,created_at,description
FROM public.audit_logs
WHERE action IN ('PERMISSION_ADMIN_OWNER_BOOTSTRAPPED','PERMISSION_ADMIN_DELEGATION_CHANGED')
ORDER BY id DESC LIMIT 20;
```

After activation, verify in the frontend/API that the intended owner sees `can_configure:true`, a non-owner manager cannot configure owners/delegations, a delegated manager sees only its allowed edit capabilities, stale reviews fail409, and revocation disables a previously loaded permission editor. Test unauthorized/foreign IDs through the backend, not only hidden controls. Core database compatibility/startup verification remains mandatory. This optional private module additionally validates columns, constraints, exact private helper identity/dependencies, triggers, forced RLS, policy roles and effective browser ACLs before using configuration. It never weakens the public release contract or hides a failed check.

## Security boundaries and remaining prerequisites

The restricted `purchase_backend` database role has SELECT-only access to owner metadata and DML only on delegation metadata. Browser roles have no private schema/table/function access, including effective inherited grants; unsafe grants are rejected. Backend RLS isolates the service role from browsers, not individual HTTP users: the service independently enforces current identity, institute, explicit owner membership and finite envelopes on every mutation. A runtime connection using privileged `postgres` can bypass database ACL/RLS; this feature does not change credentials or claim that such a role is least privilege. Validate the actual runtime role in the approved environment before activation; do not change it blindly as part of installing these patches.

Owners and delegates must remain active and in their recorded institute, and retain current `permissions.manage`. Changes suspend authority on the next request. Delegations also require an active eligible configuring owner, and their codes must remain within that owner's current envelope. No arbitrary permission strings, protected grant codes, self-edits, owner edits or cross-institute targets are accepted. Configuration uses the same advisory lock as direct-grant writes, canonical user/role locks, content-based review versions and transactional audit. Audit failure rolls back configuration and revisions. Stale direct-grant reviews include the database policy revision and cannot outlive revocation.

The configuration API is `/api/permissions/administration` (GET) and `/api/permissions/administration/:userId` (PUT). Existing permission APIs retain the Phase1 contract; updated clients write through `/api/permissions/users/:userId/direct-grants`, which an old backend rejects instead of misreading a new body as an empty legacy list. No generic SQL executor, automatic bootstrap, provider API, standalone publication or deployment action is added.

## Failure recovery

Do not drop populated configuration tables or restore an old grant snapshot. Revoke an ordinary delegation through an authorized owner and retain its inactive row/audits. Recover a lost owner through a separately reviewed privileged SQL transaction, preserving old ownership and grant evidence. If all owners are deactivated or moved, the page correctly fails closed; a role name alone cannot recover ownership.

A failed schema/bootstrap transaction rolls back atomically. If code must roll back, PR122's file policy must stay unconfigured/read-only, and the new direct-grant URL must continue to fail safely on older backends. Do not roll back below the audited Phase1 backend or restore an unrestricted legacy permission writer. Leave the private schema/audit data intact for a forward fix. Schema uninstall and root-envelope changes are not an automatic rollback mechanism. No database rollback is presumed reversible.

## Validation scope

Evidence is recorded in the PR with exact source hashes/CI links. Disposable PostgreSQL16 tests exercise the full existing integration profile and the new schema/bootstrap/configuration paths, positive and negative authority, audit rollback, concurrent stale reviews and preservation of business grants/public catalog. A separate pinned PostgreSQL17 feature smoke tests the actual private schema, bootstrap, delegation, direct-grant/revoke integration, browser denial and backend owner read-only ACLs against synthetic minimal canonical metadata. That smoke is not full-application or live Supabase certification. Real project identity, backups, owner IDs, permission envelopes, actual runtime-role access and browser UAT remain operator prerequisites. No hosted database was accessed or changed.

## Approved release registration

On 2026-11-30 the owner explicitly authorized the exact PR123 registration proposal after the earlier automatic approval rejection. The proposal JSON is retained as the immutable before-update review record; its `REVIEWABLE_NOT_APPLIED` status and eight findings describe that earlier snapshot, not the current inventory.

The applied scope is exactly three changed source checksums, three new application sources, two new manual-only SQL registrations, aggregate recomputation, generated-bundle/checksum/reproducibility bindings and the necessary 107-artifact regression assertion. This authorization includes no hosted SQL execution, database access, deployment, merge or blanket inventory regeneration.

Application digest: `23c51ac70586f35436641152fddfe5f51692c03978012d13ab5bd8d1525da256` → `98bcea7e49ee00fdd0cd041eadbb8af55a3231de565444e06b1237921934d094`.

Generated release reference: `wici-permission-administration-2026-11-30-r1` → `wici-permission-configuration-2026-11-30-r1`.

Generated bundle SHA256: `b1c8e8836d3f38a46f9a542e51b2d69d2a33ad5ce1724980c211ec3c44c823e9` → `59f6e3702cf553a7cf620263ec86acd330f4038419a4969fe6736fb5e28452a9`.

An independent byte comparison confirms the generated SQL differs only by exact digest/reference substitutions. SQL bodies, permissions, prerequisites, schema contracts and historical execution statements are unchanged. All other 104 original locked artifact entries and bytes remain unchanged. The two additions are `manual_configuration_migration` with UNVERIFIED execution evidence and null numbered IDs. No runtime-source evidence was rewritten, highest numbered migration remains 73, and SQL073 stays manual recovery only. `verifyFiles` and the source-integrity CLI now return zero findings. The two SQL patches are not added to the recovery bundle or any automatic migration plan.

## Local validation before authorized registration

- Complete backend Jest: **2,058 passed / 10 failed**, 243 suites. All failures are in the four source-integrity/governance/startup/reproducibility suites (`runtimeDeploymentCompatibility`, `databaseReleasePaths`, `databaseReleaseGovernance`, `wiciRecoveryProfiles`) because the exact eight registrations above remain unapproved. No checksum gate is skipped or waived.
- Focused permission service/API tests: **31 passed**, four suites.
- Complete frontend Jest: **589 passed**, 127 suites; frontend ESLint and optimized build passed; English/Arabic localization audit passed.
- Infrastructure/security/release regressions: **575 passed / 1 failed**, no skipped tests. The remaining staging source-integrity test reports the same eight pending registrations. The four initial manual-sync fixture failures were an unavailable local `git-subtree` tool; the complete rerun with the existing helper available passed those tests.
- Disposable PostgreSQL16 integration: **119 passed** (43 receipt acceptance, 34 SCOP foundation, 11 final disposition, 13 direct-permission administration, 18 delegation configuration). Includes actual transaction/audit failure, concurrent updates, cross-institute owners, revocation, browser denial, substituted function/trigger, root-write/TRUNCATE authority, CRLF helper identity, and preservation of the canonical public catalog.
- Pinned PostgreSQL17.11 synthetic feature smoke passed. An initial harness connection hit the image's temporary initialization server; the final run waits for the real loopback TCP SQL connection before executing the feature checks. This is not hosted Supabase or full-application certification.
- Credential scans: **source PASSED** (1,652 files), **frontend build PASSED**, no findings.
- All **105 existing locked artifact byte hashes match** the base, canonical contracts untouched, highest manual number73, SQL073 still `manual_recovery_migration`. Source integrity deliberately remains BLOCKED on exactly three changed source checksums and five unregistered artifacts. No hosted SQL, production access, migration receipt/attestation insertion, standalone push or deployment occurred.

GitHub exact-head CI results and the immutable commit are recorded in the draft PR, separately from these local results. The failures in this section are historical before-registration evidence; see the current validation results below.

## Validation after authorized registration

- Full backend: **2,068 passed**, 243 suites; all ten previously failing governance/startup/path/reproducibility tests pass.
- Full frontend: **589 passed**, 127 suites.
- Infrastructure/security/release regressions: **577 passed**, zero failures and zero skips. Includes the readiness-auditor correction for exactly105original+2approvedmanual-only artifacts; negative cases reject unreviewed additions, altered classification/evidence/IDs and any changed SQL073 hash/manual-only state.
- Source integrity and `verifyFiles`: **PASSED, zero findings**,107registered artifacts, highest numbered migration73. Exact approved six source identities and aggregate match the proposal.
- Generated bundle: only the approved source-digest and release-reference substitutions;104other original entries/bytes unchanged. No historical migration SQL, runtime evidence, schema contracts or deployment hard stops changed.
- The unchanged feature's prior119disposable PostgreSQL16 scenarios and PostgreSQL17 feature smoke remain separate evidence; no database/SQL test was newly executed for this metadata-only update, and no hosted database was accessed.

Exact new-head GitHub CI results are recorded separately in PR123. The PR remains draft for review; database installation/bootstrap and any deployment remain manual, separately reviewed operations.
