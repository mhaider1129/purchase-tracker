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

## Locked source attestation blocker

Automatic approval review rejected refreshing three changed backend source hashes and generated recovery bundle/test bindings because the earlier authorization applied to PR117. The protected files remain unchanged. The exact proposed refresh is recorded in [procured-status-attestation-proposal.json](procured-status-attestation-proposal.json). It requires separate authorization; source integrity remains fail-closed. SQL073 must remain manual-only, all historical migration bytes/hashes must remain unchanged, and generated SQL differences must be restricted to the new source digest/release reference. No SQL execution is required or authorized.

## Verification

Disposable PostgreSQL regressions cover historical partial labels, single/multiple/partial purchases, rejected lines, no lines, zero/null demand, large fractional quantities, unable-to-procure lines, Warehouse Supply and terminal/technical states. They assert that projection does not mutate stored history or invent completion authority. Existing priority parity/canonical-call-count and transaction deadline tests remain intact. Backend unit tests cover event-response status and workspace summary. Frontend tests cover blocked approval/inspection/evidence states and enabled verified completion. Full-suite results and remaining governance failures are reported in the draft PR.

Local validation: 2,010 backend tests pass; ten tests in four governance/startup suites fail only on the three unchanged locked-source hashes. All 572 frontend tests pass, with the final 15 affected frontend tests rerun after the last edit. All 101 selected security/release/deployment regressions and all three disposable PostgreSQL tests pass. Localization audit reports zero missing interface messages. Final lint/build results are recorded in the PR. Official release gates remain blocked, not waived.
