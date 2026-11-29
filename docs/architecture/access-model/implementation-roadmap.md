# Access model implementation and rollout

This PR completes the source audit and design stage only. It changes no runtime authorization. Baseline and evidence: [current-state-audit.md](current-state-audit.md), [role inventory](role-dependency-inventory.json). Target: [target-design.md](target-design.md).

## Dependencies

```mermaid
flowchart TD
  A[Current permission editor and admin safety] --> B[Effective grant provenance and reviewed parity baseline]
  O[Existing organization positions and delegations] --> R[Scoped responsibility and capability resolver]
  B --> C[Additive personnel metadata and scoped multi-role assignments]
  C --> S[Shadow access decisions and tuple-scope tests]
  R --> S
  S --> P[Pilot request submission and procurement eligibility]
  P --> D[Warehouse contracts finance and remaining consumers]
  D --> L[Retire legacy role authority after coverage and parity review]
  R --> Q[Separate approval-route cutover review]
```

## Recommended first implementation PR: permission-management correctness

Address IAM-01 and IAM-02 before adding multi-role controls:

- Introduce a non-mutating grant breakdown in the existing permission service: direct, role-derived and effective permissions, their sources and current scope. Preserve current effective behavior for existing consumers; account for implicit admin separately and do not promote it into stored grants.
- Expose/read that breakdown through the existing permissions route. Update the existing Management editor to edit direct grants only, show inheritance and distinguish direct-removal from effective-revocation. If old clients submit ambiguous effective arrays, reject or use an explicitly versioned compatibility contract; never silently reinterpret them.
- Require current actor and target institute authority, a reviewed administrative delegation envelope, protected-capability checks, expected version/concurrent-update control and one transaction with before/after audit. Missing administrative policy configuration fails closed for the new write path, without accidentally revoking every existing admin through an unreviewed rollout.
- Preserve existing direct grants not explicitly changed. Reject malformed arrays, unknown codes, duplicate/ambiguous inputs and unauthorized targets. Saving an unchanged form must not copy role grants into direct grants.
- Add service, controller/API, component and disposable PostgreSQL transaction tests. Test grantability vs executable authority, self-escalation, cross-institute edit, inherited/direct overlap, revoked actor, stale concurrent save, audit failure and last-administrator concurrency. Show exact effective impact and audit evidence.

No multi-role or approval-routing cutover in that PR. Its safe administrative bootstrap and any additive schema needed for grant versioning/delegation require explicit review. Do not fabricate a migration or permission catalog entry in this design PR.

## Subsequent implementation stages

| Stage | Deliverable | Required gate |
|---|---|---|
| 2: additive data foundation | Separate descriptive job/profession fields, stable role identity, effective-dated user-role assignments bound to validated scope; reuse current roles, permissions and positions | Reviewed manual additive SQL, backup/restore evidence, duplicate role-name/orphan report, canonical contract/runtime checks and locked-source attestation updates where required; no live authority switch |
| 3: shadow access | Shared contextual resolver, per-assignment provenance, effective validity and optional explicit denial model; compare legacy vs proposed action+resource decisions | Zero unexplained **gains** and zero unexplained **losses** in reviewed fixtures and operator-approved live metadata snapshots. Do not carry a current unsafe grant forward solely for parity; remediate through owner review. Readiness counts alone cannot certify safety. |
| 4: submission/procurement pilot | Decouple Medication/Maintenance submission and buyer eligibility from role strings; update backend, frontend, candidate directories, autoassignment and notifications together | Exact same institute/warehouse/assignment/qualification and business-state checks; explicitly review any changed eligibility. Include pharmacist requester+buyer and doctor HOD scenarios. Rollout scope/feature flag defaults to legacy behavior until approved. |
| 5: sensitive and remaining modules | Contracts, P2P/finance, warehouse, stock, technical review, planning, reporting/export, AI tools, sockets, jobs and integrations | Per-module authorization matrix, revocation/race testing, explicit current grants, maker/checker tests, current document ownership, attachment/export access, no overlapping worker authority |
| 6: legacy retirement | Remove live dependence on `users.role`, default grant regeneration and role-name approver selection; preserve historical labels | Complete consumer inventory reviewed, rollback compatibility proved, operator acceptance and monitored pilot evidence. Approval-engine live activation remains a **separate** reviewed operation. |

Do not automatically combine old direct grants with new role grants in a way that widens scope. Do not delete historical role names, audit actors or approval snapshots. Review configuration writes, new accounts and registration flows, admin bootstrap, identity endpoints and all non-HTTP consumers alongside runtime reads.

## Migration and deployment controls

1. Back up application schema, role/permission/scope assignments and approval/organization metadata using the approved operator procedure. Include grant provenance and sensitive administrator recovery arrangements; keep exports private, not in Git. Record actual live schema evidence rather than treating context exports as a certificate.
2. Produce read-only orphan/case-collision/ambiguous-head/default-grant reports for operator review. Current source audit has no such live results. Resolve institute and ownership gaps before any mapping.
3. Apply only a separately reviewed additive SQL patch manually. It must validate prerequisites, lock/time out safely and abort on inconsistent mappings; no historical migration replay, default superuser assignment or inferred historical approval evidence.
4. Record legacy and proposed effective decisions at the same action/resource/time context and approved scope. Distinguish equal effective sets from changed provenance. Test role rename/removal, user expiry/deactivation, delegation boundaries and concurrent revocation. No denied read should leak record existence or patient data.
5. Update canonical database contracts, release source attestations and generated recovery bindings only through the existing reviewed governance process. Preserve historical SQL checksums; use a new release reference for changed source bindings. Never bypass startup verification or manufacture receipts/attestations to make the rollout pass.
6. Deploy compatible readers before enabling writers and contextual decision use. Activate a bounded pilot only after review; retain an audited feature decision and recovery owner. No server, publishing or staging activation is part of this PR.

Rollback means stopping new assignment writes and restoring a previously tested compatible application mode **only if it still respects all committed revocations/denials**. A flag flip to a legacy resolver that would regrant revoked access is unsafe. Before deny/multi-role activation, prove a conservative compatible projection or keep the corrected authorization service active and fix forward. Preserve assignment/audit history; do not drop tables or restore an old grant snapshot over legitimate subsequent changes. If authority cannot be proven, deny the affected action and escalate to the designated access administrator. Database rollback is not presumed reversible.

## Acceptance and test matrix

| Area | Mandatory evidence before activation |
|---|---|
| Personnel separation | Changing job title/profession cannot change effective grants, scopes, existing approvals or procurement assignments. Nullable metadata preserves existing user creation/login. Arabic/English descriptions are not authorization keys. |
| Several access roles | One user can request and procure within authorized scope. Removing/expiring a role removes only its grants, preserving deliberate direct grants; unrelated roles do not expand each other's scope. |
| Giving and taking access | Effective editor explains every source. Direct removal cannot falsely claim inherited revocation. If individual denies are implemented, their scope/precedence/expiry must be enforced in every consumer and stale session/worker. |
| Management safety | Unknown/malformed requests fail; unauthorized/foreign/self-escalating writes fail; grantability does not imply execution. Audit failure rolls back; concurrent saves and last-admin removals cannot race. |
| Approvals | A physician/pharmacist HOD has both valid scoped responsibility and capability. No title-only or wrong-institute approval; ambiguous holders fail; delegation expiry works; self-approval/override policies remain explicit; historical routes and semantically distinct attestations stay intact. |
| Domains | Medication and maintenance eligibility, buyer directory/autoassignment, stock/warehouse scope, contract steps, financial maker/checker and linked document checks, exports, attachments, AI and workers tested for both allow and deny. |
| Scope | Procurement A plus read-only B never permits procurement B. Missing institutes/foreign warehouses/contradictory ancestors fail closed; finance does not inherit request cross-institute overrides. |
| Security/runtime | No JWT/browser/body grant authority; live DB revalidation for sensitive commands; revoked/deactivated actors denied; socket/job/download cache behavior verified; unavailable authorization fails closed. |
| Compatibility | Existing approved workflows work without silent privilege changes; zero unexplained old/new access diffs; old clients cannot overwrite inherited/direct provenance; Windows/Linux release gates and local synthetic integration pass. |

## Risks and unresolved evidence

- Global administrator and grantability policy, protected capability list, required professional qualifications and statutory segregation rules need owner/security/department-lead review. Job-title vocabulary is a personnel policy, not a permission catalog.
- Role inheritance and direct grants overlap today; current default grants may have been materialized directly. Source code cannot distinguish intentional direct exceptions from historical defaults. Do not delete or reinterpret them automatically.
- Merging several roles with independent unioned scope arrays can create privilege gains even when the permission-name set seems correct. Contextual grant evaluation must precede multi-role activation.
- Some current role references are display/history or workflow descriptors; blind search-and-replace can alter approval meaning or reporting. The machine inventory is triage evidence, not a vulnerability proof or exhaustive removal checklist.
- Live data, browser UAT and real authorization configuration were not inspected. No claim is made that every existing route currently enforces segregation or scope uniformly.

## Validation for this audit PR

Only architecture documents and a source-hash-bound triage inventory change. No application runtime, permissions, migration, contract, checksum manifest, generated SQL, deployment flag or workflow changes. No migration is required and no deployment is needed for these documents.

Run existing permission/authentication, role-controller, organization-authority, request-read, approval-policy/delegation and Management/hierarchy/delegation UI regression suites. Verify every inventory file hash and matched line against the baseline; verify the105 locked artifacts and source manifest without regeneration. Record actual results and exact-head CI links in the PR. These tests verify the existing baseline, **not implementation of the proposed model**. New acceptance cases above are required in the later implementation PRs.
