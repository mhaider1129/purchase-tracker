# Reviewed closure of legacy final procurement decisions

## Problem and meaning

Legacy item `completed` is a final commercial decision, not proof of receiving its entire approved quantity. A request with completed-short lines and `not_procured` lines cannot truthfully be declared fully delivered. Previously it also had no actionable request-level resolution, so it stayed in active procurement with an unusable Mark Completed action.

The new **Close with exceptions** action records an explicit management decision to stop procurement coordination. It sets the existing request status **Closed**, not Completed, and preserves original demand, purchased quantities, item decisions, costs and physical fulfillment flags. It does not cancel any supplier commitment or settle financial balances. The existing Mark Completed action and default lifecycle completion guard remain unchanged.

## Eligibility and authority

- Reload the active actor and explicit permissions from the database. Require `requests.manage`, the owning institute, existing department/section scope, and coherent department/section ownership. Role names, requester ownership, browser flags and body institute IDs cannot grant closure.
- Restrict to approved/assigned/in-progress legacy non-warehouse requests, with no pending approval, inspection or inconsistent completion evidence.
- Every non-rejected line must have a final completed, purchased, not-procured/unable, or cancelled disposition. Demand quantities must be valid; purchased dispositions require full purchased quantities. At least one explicit legacy/exception disposition is required; ordinary purchased-only requests retain the receipt/fulfillment path.
- No governed RFx, award, PO, GR, warehouse handoff, SCOP profile, request-linked reservation, pending overage decision, or canonical stock/receiving/fulfillment evidence may exist. Those workflows retain their original closure requirements; this coordinator does not compensate or bypass them.
- Missing closure prerequisites disable this option. They do not create tables, change permissions or fabricate migration evidence.

## Review, transaction and audit

The workspace returns a server-generated snapshot digest over the ordered item decisions and their exact stored quantities. The manager reviews the item list and enters a reason of 10–2000 characters. The command locks the parent request, reloads authorization and source evidence, locks the line decisions and compares their digest. A stale review fails without mutation.

The coordinator reuses the existing request lifecycle transition service, policy, transactional audit and notification outbox. Its private transition definition permits only this guarded closure from approved/in-progress states; the default lifecycle matrix is unchanged. The audit records the reviewer, reason, institute, original statuses, quantities and basis `LEGACY_FINAL_DISPOSITIONS_NOT_FULFILLMENT`. `completed_at` is not created by this closure. Audit/outbox failure rolls back the state change.

Concurrent retries serialize on the parent. A committed Closed state is acknowledged idempotently only when its matching exception-closure audit exists. An unrelated historical Closed row cannot be represented as a newly reviewed exception or given a fabricated audit record.

Parent locks and explicit Closed checks protect subsequent item additions, procurement quantity/status changes, overage approvals, new RFx/awards, POs and request-linked reservations. Read access to sourcing history is preserved. No automatic reopening is introduced.

## API

Existing endpoint: `PATCH /api/requests/:id/mark-completed`.

Normal requests without a resolution keep the existing authoritative physical completion behavior. The opt-in closure body is:

```json
{"resolution":"final_dispositions","reason":"Reviewed final decisions; the remaining quantities will not be supplied.","snapshot":"<digest returned by GET full-details completion.final_disposition_closure>"}
```

Successful closure returns `status: "Closed"`. Unknown resolution values fail. Neither a client `can_close` value nor a supplied target status is trusted.

## Reporting and rollout

Closed requests move out of active work and into closed/assigned history. The compatibility Completed filter remains separate. Canonical fulfillment and financial quantities stay unchanged; reporting labels an unfulfilled Closed request `closed_unfulfilled`, rather than fully fulfilled or awaiting more procurement. The workspace preserves the item-level shortages and explains that closure is not delivery.

No database migration is required: this uses existing Closed status, audit/outbox and source tables. No production server/database access or hosted SQL execution was performed. The screenshots alone cannot certify eligibility of live request800; current sources are verified by the action before it is offered and again before commit. Existing governed records or inadequate actor scope still block this legacy option.

After review, green integrity/CI and merge, use the existing owner-operated synchronization/deployment workflow. No production, staging or publisher switch is activated. Rolling back application code must preserve committed Closed/audit history; do not reverse quantities, payments or inventory to undo a UI rollout.

## Verification and source governance

Real disposable PostgreSQL tests cover short-completed plus not-procured lines, unchanged item/stock/financial records, distinct archive/fulfillment reporting, duplicate/concurrent commands, stale snapshots, pending decisions/approval, revoked authority, foreign actors, audit/outbox rollback, concurrent PO creation, historical closure provenance and post-closure sourcing/reservation denial. They run in the existing SCOP profile alongside canonical receipt/acceptance and allocation regressions. Component tests cover explicit review, reason validation, cancellation, Closed refresh and preserved unverified delivery.

The locked-source refresh proposal and actual test/CI outcomes are reported separately; no failed release check is waived. Historical migration bytes and classifications must stay unchanged, SQL073 remains manual-only, and an offline generated recovery bundle may change only its source-digest/new release-reference bindings after authorization. No generated SQL is to be executed for this code fix.

The owner authorized the exact fourteen-source refresh after the scope was presented. The [attestation record](final-disposition-attestation-proposal.json) preserves every old/new source hash. The aggregate changed from `c8d024e43b65dded8bf95165417f672f2b1ebc008f84df730662e06bcb2f734f` to `4b5ed6c3f20c2d4e912a7c5e8bd95fca4eea9eb16b56e06928915e8fcd870c2d`. The approved offline generator rebound its operator bundle to `wici-final-dispositions-2026-11-29-r1`; exact normalized byte comparison proves only the source digest and release reference changed. The generated bundle checksum/byte count and reproducibility test were updated accordingly. All other 104 locked artifacts, historical migration SQL/checksums, contracts and classifications remain unchanged. Inventory verification returns zero findings. No generated SQL was executed.

## Local validation record

- Initial backend complete suite, Node 20: 2,027 passed; 10 failed across four governance/startup suites because fourteen changed source hashes were not yet re-attested. The authorized refresh resolves the inventory discrepancy; final rerun and exact-head CI results are recorded in the PR.
- Focused closure/item/overage suite: 46 passed.
- Final disposable PostgreSQL run: 11 exception-closure, 34 SCOP foundation and 43 goods-receipt acceptance scenarios passed (88 total). The reservation-history fixture uses an actual seeded stock ID, and the final run completed with exit 0.
- Frontend complete suite: 576 passed across 124 suites; ESLint and production build pass (final confirmation recorded in the PR).
- Release selection, security, automation and manual deployment/synchronization regressions: 101 passed, zero skipped.
- Source credential scanner: passed, no findings. Interface catalogue audit: zero missing messages; existing literal JSX candidates remain an audit follow-up, not a claim of full translation coverage.
- All historical SQL and 104 non-generated locked artifacts remain byte-identical. Fourteen registered application-source attestations and the generated operator bundle binding were explicitly refreshed; inventory verification has zero findings. SQL073 remains `manual_recovery_migration` with unverified historical execution evidence.

The disposable PostgreSQL runner is distinct from the locked release certification tests: it computes a current-source fixture inventory and uses only a local ephemeral database. It does not certify a live database or fabricate release evidence. Final PostgreSQL results and exact-head GitHub CI links are recorded in the PR.
