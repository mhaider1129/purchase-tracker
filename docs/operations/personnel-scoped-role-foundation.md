# Personnel and scoped role proposals — data foundation

## What is implemented

Management → Access control → **Personnel and access roles** separates descriptive job title/profession from the existing legacy role. Explicit institute access owners can edit personnel metadata and prepare multiple role proposals, each with its own institute/department/warehouse scope, finite validity interval, capability snapshot and audit reason. Existing organizational positions are displayed from the current hierarchy; positions and acting delegations remain managed there.

**This stage does not activate multiple live roles.** `users.role`, current direct/role grants, approval routes, clinical eligibility, procurement assignments, receiving and financial safeguards remain authoritative. No live resolver reads the new tables. SQL permits only PROPOSED and REVOKED proposal states; there is no activation endpoint or flag. Revoking a proposal withdraws only that proposal, not current access. Dates are desired/proposed validity, never evidence that historical access was granted. No automatic backfill or title-to-permission mapping occurs.

For example, a pharmacist's professional profile can be recorded while separate Requester-in-Department-A and Procurement-in-Warehouse-B proposals are reviewed. Their scopes remain separate; a procurement permission in Warehouse B cannot borrow the Requester scope. A Doctor/HOD position remains an organizational responsibility; profession text cannot select an approver or bypass maker/checker rules.

## Current access and administrative boundaries

The existing `permissions.manage` capability and explicitly bootstrapped, active same-institute owner in `wici_access` are required. Delegated direct-permission editors are not automatically promoted to personnel/role-proposal owners. Owners can describe their own profession, but cannot propose roles for themselves, inactive accounts or access administrators. Self proposal revocation requires independent review. Ordinary proposals must use registered stable role IDs and an entire capability set inside the owner's current finite envelope. Empty, implicit-Admin, protected or out-of-envelope roles cannot be proposed. Nothing automatically expands the envelope or copies the owner's executable privileges.

Existing owner setup from PR123 is a prerequisite; these patches do not select or create another owner. If the role picker is blocked, review the exact capability list and owner envelope separately. Do not copy all permissions, change live role definitions, or infer authority from SCM/Doctor/Pharmacist/HOD labels simply to enable the picker. An empty role definition is not equivalent to the old default-grant seed function. Changing live role definitions can affect existing users and requires its own impact review.

Every new write reloads actor/target/scope evidence, uses the existing shared permission-administration mutex and row locks, binds a current review version, requires a reason and audits in the same transaction. Audit failure rolls back. Proposals are immutable except one-way withdrawal; changing scope, dates or capabilities requires withdrawing and creating a new proposal. Overlapping proposals for the exact same user/role/scope interval are rejected. Expiry, inactive users, changed role grants/creator authority and invalidated scopes prevent review-ready assessments. A stale scope can still be withdrawn without rewriting its historical identity.

The private module verifies columns/defaults, PK/FK/check semantics (including validation/update/match/deferred state), helper identity, trigger conditions/arguments, forced RLS, policy roles and effective browser ACLs. Unknown or partial schema fails closed; missing schema shows setup, not an unrestricted fallback. The optional contract is new feature metadata, not a regenerated public release contract. It was built from the new SQL in an owned disposable PostgreSQL17 fixture and verified against the full PostgreSQL16 fixture. This is not live Supabase certification.

## Legacy direct-grant preservation fix

The old user role-change handler called `applyDefaultRolePermissions(..., replaceExisting:true)`, deleting/reseeding direct permissions. That call is removed for role changes. Current inherited grants still follow the existing role resolver; persisted direct grants are retained. New-account defaults remain unchanged elsewhere.

**Changing a legacy role is not complete access revocation.** Some historic direct grants may have been materialized defaults, indistinguishable from deliberate grants. No provenance is invented and none are automatically deleted. Review all effective sources separately. Protected financial/administrative grants may require a separately approved administrative procedure; the Phase1 editor does not silently remove them.

The old Roles CRUD/user assignment/deactivation surfaces still use their existing authorization model. This PR is not system-wide IAM hardening or last-administrator protection. These writers, non-HTTP consumers and current hard-coded role eligibility require staged review before any live multi-role cutover.

## Manual SQL Editor order

**MANUAL DATABASE MIGRATION REQUIRED.** No hosted database was accessed or changed. Test in the intended Development project first. Independently confirm the Supabase dashboard project reference (`bcvfosxcyvarieiinovo` for the previously identified Development project); SQL literals or current_database() cannot prove project identity. Production is not an authorized target in this task. Back up relevant schema, users/roles/direct grants/scopes, existing access-owner metadata and audit records and verify recovery access. Keep exports private and omit password/token/business/patient fields.

1. Ensure the PR123 `wici_access` schema/explicit owner bootstrap exists and is compatible. Provision any reviewed restricted `purchase_backend` role before installing this optional module. Do not change runtime credentials or disable RLS as part of setup.
2. Review these read-only diagnostics in SQL Editor:

   ```sql
   SELECT current_user,current_database(),version();
   SELECT rolname,rolsuper,rolbypassrls FROM pg_roles WHERE rolname=current_user;
   SELECT lower(btrim(name)) AS legacy_key,array_agg(id ORDER BY id) AS role_ids
   FROM public.roles GROUP BY lower(btrim(name)) HAVING count(*)>1;
   SELECT r.id,r.name,array_agg(p.code ORDER BY p.code) FILTER(WHERE p.code IS NOT NULL) AS permissions
   FROM public.roles r LEFT JOIN public.role_permissions rp ON rp.role_id=r.id
   LEFT JOIN public.permissions p ON p.id=rp.permission_id GROUP BY r.id,r.name ORDER BY r.id;
   SELECT u.id,u.role,u.institute_id FROM public.users u
   WHERE NOT EXISTS(SELECT 1 FROM public.roles r WHERE lower(btrim(r.name))=lower(btrim(u.role)))
   ORDER BY u.id;
   ```

   Missing/ambiguous legacy mappings are evidence for review, not a reason to guess a role ID or replay migrations. Resolve identity/collision questions before registering that role. No login, patient, request, invoice or payment rows are needed.
3. Review and manually execute `purchase-backend/sql/operator-configuration/access-model-foundation.sql`. It creates only `wici_access_model`: profiles, stable role-code metadata, non-live proposals and an invoker scope/immutability guard. Three tables have forced RLS. Browser roles receive no schema/table/function access; restricted backend reads stable codes and only inserts/updates metadata. No delete/truncate/owner-code write rights are granted to it. Unsafe effective inherited browser/backend privileges abort installation.
4. Verify the postflight evidence below. Never expose the schema through Supabase REST, grant browser access, or replay the installer if it already exists. It deliberately aborts instead of overwriting. New FKs may briefly lock referenced metadata tables; the short lock timeout aborts safely. They also deliberately prevent deletion of referenced users, roles, departments and warehouses; retain/deactivate metadata rather than deleting history.
5. For each independently reviewed existing role, edit **only the parameters** in `purchase-backend/sql/operator-configuration/access-model-role-codes.sql`:

   ```sql
   reviewed_role_id integer := NULL; -- actual reviewed public.roles.id
   stable_code text := '';          -- stable unique ASCII code, e.g. requester
   operator_reason text := '';      -- actual reviewed reason,10–2000characters
   ```

   Defaults intentionally fail with `REVIEWED_ROLE_CODE_PARAMETERS_REQUIRED`; do not run unchanged. IDs/codes are not inferred from names, profession or a default first account. The selected role's normalized legacy name must be unambiguous. Registration is SQL-operator-only, audited with actual current_user and actor_id NULL, and cannot overwrite an existing ID/code. It grants no permissions or user-role membership. Use the privileged SQL Editor role without disabling forced RLS.
6. Clear an aborted SQL Editor transaction with `ROLLBACK;` before a corrected retry. Neither patch writes release receipts/attestations, executes SQL069–073, changes a historical hash, or creates database roles. Both are manual_configuration_migration artifacts, excluded even from explicitly requested automatic plans. SQL073 stays manual recovery only.
7. Deploy matching reviewed backend/frontend only after source registration, passing exact-head CI and operator approval through the existing deployment workflow. This task performs no deployment. Open Management → Personnel and access roles; select the intended person, review live legacy evidence, save descriptive metadata or prepare scoped/time-limited proposals with reasons. This does not grant the proposed access. The directory is limited to the first500same-institute users; direct IDs remain independently scoped/validated on the API.

## Postflight metadata evidence

```sql
SELECT c.relname,c.relrowsecurity,c.relforcerowsecurity
FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
WHERE n.nspname='wici_access_model' AND c.relkind='r' ORDER BY c.relname;
-- Exactly3tables, all RLS enabled and forced.
SELECT tablename,policyname,roles,cmd,qual,with_check
FROM pg_policies WHERE schemaname='wici_access_model' ORDER BY tablename;
-- Only the reviewed purchase_backend policies when that role existed at installation.
SELECT role_id,code,recorded_at,recorded_by,reason FROM wici_access_model.role_codes ORDER BY role_id;
SELECT user_id,institute_id,job_title,profession,revision FROM wici_access_model.personnel_profiles ORDER BY user_id;
SELECT id,user_id,institute_id,role_id,department_id,warehouse_id,valid_from,valid_until,status
FROM wici_access_model.role_proposals ORDER BY created_at,id;
-- No ACTIVE state exists; do not treat desired dates as proof of live access.
SELECT action,actor_id,target_id,created_at FROM public.audit_logs
WHERE action IN ('PERSONNEL_PROFILE_UPDATED','ACCESS_ROLE_PROPOSED','ACCESS_ROLE_PROPOSAL_REVOKED','ACCESS_MODEL_ROLE_CODE_REGISTERED')
ORDER BY id DESC LIMIT 30;
```

Capture before/after **actual current** effective grants using the existing reviewed permission endpoint/metadata checks, not a guessed flat union. Profile and proposal changes must not change users.role, direct grants, existing approval identities, business assignments or effective runtime access. Validate the actual runtime DB role separately. A privileged postgres connection bypasses ACL/RLS; this feature does not change credentials or claim that such a connection is least privilege.

## Recovery and next-stage gates

Missing schema is optional and read-only; malformed installed schema fails only the new feature closed. Never disable core startup/source verification or RLS to make it usable. Preserve metadata and audits on a failed deployment. A failed installer/registration transaction rolls back; an already installed schema requires a reviewed forward patch. Never drop populated tables, restore an old permissions snapshot over committed changes, or roll back to the destructive direct-grant reseeding writer.

Moving an account between institutes requires independently reviewed reconciliation of its historical private metadata; profiles/proposals are not silently reassigned. Role display-name changes do not rewrite stable codes or proposal IDs, but legacy users.role still depends on names until its own cutover. Registered role deletion is intentionally restricted.

Before live multi-role use: implement a contextual shadow resolver; compare action/resource/time decisions (including unexplained gains AND losses); review legacy admin writers and direct-grant provenance; test independent scopes, expiry/revocation/races, clinical qualification, assignments and maker/checker separation across HTTP, sockets, jobs, exports and integrations. A pharmacist Requester+Buyer must not gain cross-institute procurement or self-approval. Approval-engine activation remains separately reviewed. No activation endpoint, deployment switch or synchronization publishing is enabled here.

Exact local tests, source-registration proposal and GitHub CI outcomes are recorded in the PR. Source checksum findings must not be suppressed. Initial module tests are synthetic evidence only, not a compatibility certificate for Development or Production.

## Original protected-registration proposal (before authorization)

At the original proposal head, the protected files remained unchanged. Automatic approval review rejected the new inventory/recovery/reference/count refresh because this feature authorization did not explicitly cover that exact protected scope. Earlier PR123 approvals covered a different source set and are not reused.

Review `docs/operations/access-model-attestation-proposal.json`: exactly two changed sources (`controllers/usersController.js`, `routes/permissions.js`), three new application sources (optional contract, repository, service) and two new manual SQL files. At that head, seven real inventory findings remained enforced and all107existing locked artifact byte hashes matched the base. No existing SQL, canonical public contract, runtime evidence or deployment guard changed.

Proposed aggregate source digest: `98bcea7e49ee00fdd0cd041eadbb8af55a3231de565444e06b1237921934d094` → `13d10179b57ab54a3970ce370407dd9e741e5b9f5927724182c1bff5c56f6dd5`.

Proposed generated reference: `wici-access-model-foundation-2026-11-30-r1`; prospective bundle hash: `997a9ad657a5289db37fcec5d5fdb37b1d2620398b1459a61fbbb27453705992`. The existing offline generator ran in memory; exact comparison proves only aggregate-digest/new-reference substitutions. SQL bodies, grants, prerequisites and schema checks are byte-identical. Generating a proposal executes no SQL.

The requested separate authorization covered those five source bindings, two manual-only registrations, aggregate digest, generated recovery checksum/reference/reproducibility bindings and corresponding109-artifact count/discovery tests (105original+4explicitmanual configuration files).106other original artifacts were required to remain byte-identical. This does not authorize database execution, fabricated receipts, automatic migration planning, checksum bypass, merge or deployment.

## Pre-authorization validation evidence and limits

- Full frontend:609passed,130suites; lint, English/Arabic parity/source audits and optimized build passed. New component and actual Management-tab tests cover profile-only writes, scoped proposals, no activation, withdrawal and stale reviews.
- Focused backend/body/API/legacy-grant tests passed. The new SQL files are separately classified manual configuration and rejected by automatic planning; SQL073 stays manual-only and highest numbered migration73.
- Disposable PostgreSQL16:140scenarios passed (21new+119baseline). Actual public-catalog invariance, unchanged live grants, independent scopes, self/foreign/protected denials, current actor audits, immutable proposals, concurrent/stale state, expiry/authority drift, audit rollback, withdrawal after warehouse deactivation, browser denial and SQL/ACL/RLS/trigger/constraint drift are exercised.
- Pinned PostgreSQL17.11 synthetic metadata fixture: installation and exact optional contract/ACL validation passed. This is **contract-only**, not full-application or hosted Supabase certification.
- Source/build credential scans passed. Infrastructure/security/release regressions:576passed,1failed (enforced source integrity), zero skips. No protected file was changed to suppress it.
- Initial full backend:2070passed/11failed. Ten failures are the four existing source-governance/startup/reproducibility suites on the seven pending registrations. The extra operator-file-count test was corrected to recognize exactly four manual configuration files and passed its focused rerun. Final full rerun and exact-head CI results are recorded in the PR.

Actual project identity, backups/recovery access, real role IDs/case collisions/orphans, finite grantability envelopes, runtime DB-role privileges, live decision parity and browser/UAT acceptance remain operator evidence requirements. These synthetic checks certify no live multi-role or production readiness.

Final native backend rerun after the discovery-test correction:2071passed/10failed,246suites. All remaining failures are the four source-governance/startup/reproducibility suites on the exact seven unapproved registrations. There are no other failing backend suites. The focused corrected manual-configuration/body/API/direct-grant set passed18tests. Source scanning of all staged candidate files passed1669files with zero findings. No test was skipped or gate waived.


## Authorized registration refresh — 1 December 2026

The owner explicitly authorized the exact protected scope above. The proposal JSON remains an immutable pre-authorization record; its `REVIEWABLE_NOT_APPLIED` status describes that earlier snapshot. The authorized refresh now registers the five application-source bindings and two manual configuration files, with no changes to feature behavior or live authorization.

The application manifest digest is `13d10179b57ab54a3970ce370407dd9e741e5b9f5927724182c1bff5c56f6dd5`. The approved offline bundle reference is `wici-access-model-foundation-2026-11-30-r1` and its SHA-256 is `997a9ad657a5289db37fcec5d5fdb37b1d2620398b1459a61fbbb27453705992`. Comparison against the prior bundle permits only the exact aggregate-digest and release-reference substitutions; SQL bodies, security checks and prerequisites remain identical.

The inventory contains109artifacts:105original and4explicit manual configuration files.106prior artifacts retain identical bytes and manifest metadata; only the generated operator bundle changes its bindings. Runtime-source metadata, migration history and execution evidence remain unchanged. SQL073 remains manual-only. Discovery/count regressions recognize exactly the four configuration paths, require null migration IDs and UNVERIFIED execution, and reject substituted paths, automatic classifications or fabricated evidence for either new file.

No SQL was executed, no database was contacted, and no migration receipt or attestation was created by this refresh. Proposals remain non-live. The manual installation and independent future live-access review requirements above still apply. Final post-refresh test and exact-commit CI results are recorded in the PR.


Post-refresh local validation: backend2081/2081tests in246suites; frontend609/609tests in130suites; infrastructure/security/release577/577tests with zero skips. Integrity verifies109artifacts with zero findings and no database connection. Source scan1669files and optimized frontend build scan report zero findings. These reruns use the final registered source bytes. Earlier PostgreSQL16/17 results above remain prior synthetic evidence; no SQL was rerun for this metadata-only refresh. Historical migration SQL, canonical public contracts and all workflow/deployment switches have no diff against the feature base.
