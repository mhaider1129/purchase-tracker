# Fully procured request status and final completion

## Confirmed source defects

`recalculateRequestProcurementStatus` computed fully purchased line counts but ignored them; any purchased quantity returned Partially Procured. Shared read projections retained that compatibility status until canonical physical fulfillment was complete. Workspace summary separately called purchasing `completed`, creating a misleading Completed badge beside Partially Procured. These are shared defects, not request1463-specific data issues.

## Correction

- Shared request-read SQL projects **Fully Procured** for active commercial stages when every non-rejected/non-cancelled requested line has a positive demand quantity and sufficient registered purchasing. Explicit unable/not-procured lines remain outstanding. Exact PostgreSQL numeric comparisons handle fractional/large quantities. No items, invalid quantities, Warehouse Supply, technical-inspection status and terminal labels are not silently upgraded.
- The read projection applies to historical requests as well as new ones. It retains existing persisted lifecycle codes so canonical approval/receipt functions continue to use their supported vocabulary. No mass status update, historical backfill or migration is required. This display dimension does not authorize further purchasing, posting or completion.
- Procurement event responses now distinguish full from partial purchasing. Existing transactional audit and authorization are unchanged. The writer's compatibility request code is intentionally retained; request read APIs derive the commercial label.
- Workspace procurement badges say Fully Procured rather than Completed for fully purchased active requests. All Requests recognizes the new display label/filter. Receiving/fulfillment is the next action, not an instruction to bypass physical evidence.
- Final **Mark Completed** still requires canonical `can_complete`, including approval, accepted receiving/department fulfillment, legacy inspection containment and source consistency. The UI now explains the blocker visibly and associates it with the disabled button. It enables the existing button when authoritative readiness is true. Purchasing, unit costs, invoicing and payment cannot substitute for fulfillment evidence.

## Limits and rollout

No production database or server was accessed. Screenshots cannot determine whether these specific requests have accepted GR/issue evidence. Where evidence is missing, the button must remain disabled; record the genuine receipt/acceptance/issue through existing canonical workflows. Never fabricate receipt rows or replay SQL067/068 to resolve a display label.

After review, passing release checks and merge, use the existing manual synchronization/deployment workflow. Confirm historical fully purchased requests show Fully Procured, actual partial requests stay partial, terminal labels are preserved, and the completion blocker identifies the remaining stage. Roll back application code through the existing deployment process if needed; do not reverse business data for this read-model correction.

## Authorized source attestation refresh

The owner authorized the documented PR119 refresh on November 29, 2026, after the initial protected-artifact review rejection. The three reviewed source entries now match their actual bytes; inventory verification returns zero findings. [procured-status-attestation-proposal.json](procured-status-attestation-proposal.json) records old/new source hashes, aggregate digests and generated-bundle hashes.

The aggregate source digest changes from `5e5e8b8b357b2f7f16f0d3431f50c8d1beba602c315cc70388801df00b372e62` to `c8d024e43b65dded8bf95165417f672f2b1ebc008f84df730662e06bcb2f734f`. The existing offline generator uses new release reference `wici-procured-status-2026-11-29-r1`; the reproducibility test uses the same reference. Exact byte comparison permits only source-digest and release-reference substitutions. SQL bodies, privileges, prerequisites and schema contracts are unchanged. All 104 non-generated-bundle artifacts retain their hashes, and SQL073 remains manual-only. No SQL was executed and no historical receipt or database attestation was fabricated. Latest master, including PR118's print-service page deactivation, is preserved.

## Verification

Disposable PostgreSQL regressions cover historical partial labels, single/multiple/partial purchases, rejected lines, no lines, zero/null demand, large fractional quantities, unable-to-procure lines, Warehouse Supply and terminal/technical states. They assert that projection does not mutate stored history or invent completion authority. Existing priority parity/canonical-call-count and transaction deadline tests remain intact. Backend unit tests cover event-response status and workspace summary. Frontend tests cover blocked approval/inspection/evidence states and enabled verified completion. Full-suite results and remaining governance failures are reported in the draft PR.

Validation before the authorized refresh passed 2,010 backend tests but failed ten governance/startup tests on the three locked-source hashes. Those failures were retained, not suppressed. Post-refresh full-suite and exact-head CI results are recorded in the PR. The earlier frontend suite passed all 572 tests, the selected security/release/deployment regressions passed all 101 tests, and the disposable PostgreSQL profile passed all three tests. Local Linux evidence is distinct from GitHub Windows/Linux verification.
