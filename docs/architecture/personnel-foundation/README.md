# Personnel foundation — WP1.2A candidate
Baseline: 649e40141560d2bd57cfd246452b804b7e65d46c.
Approved architecture: independent personnel, multiple professions and positions, vacant positions, configurable eligibility and credentials, multi-institute affiliation, reviewed role provisioning, separate business authority, future HR integration.
This candidate is not an installable release. It deliberately rolls back and is outside the release SQL inventory. No existing operational table or permission is changed.
Dates use half-open intervals [valid_from, valid_until). Personnel numbers are numeric identity values displayed with PER- prefix. No runtime grants are introduced.
## Remaining acceptance gates
- Verify actual FK types and schema ownership on disposable PostgreSQL.
- Add database-enforced primary affiliation overlap and institute employee-number rules.
- Define account-to-affiliation consistency and historical link immutability, including account reassignment.
- Add immutable personnel identity and revision enforcement.
- Integrate transaction-bound existing audit service and scoped administrative operations.
- Verify effective grants including inherited/default privileges; do not expose schema through browser API.
- Add dedicated schema signature, release inventory registration and full regression tests before installation.
- Reconcile legacy metadata without automatic professional verification or access changes.
## Rehearsal acceptance
Run candidate only against a disposable database with existing users and institutes. Confirm SQL succeeds and schema is absent after rollback. Test duplicate current account links, blank names, invalid date intervals, orphan references and duplicate external identifiers in an isolated test transaction before rollback. No tests have yet been executed.

## Second candidate revision
Primary affiliation periods cannot overlap, including historical periods. Adjacent half-open periods are allowed. Employee numbers are case-insensitively reserved permanently per institute in this candidate; rehire/reuse policy needs review. Identity updates require revision increment; account history permits only one unlink transition. Fixture tests and a local disposable database runner are provided but not executed. Account-to-affiliation consistency, default/inherited privilege review, audit and release registration remain open. The btree_gist extension is a rehearsal prerequisite; production extension availability is unverified.

## Third candidate revision
Account linkage records the institute at creation and requires an active personnel record and current active affiliation in the account's institute. This is a point-in-time validation, not a continuous authorization rule. Later account transfers or affiliation expiry must be surfaced by reconciliation; they do not change legacy access. Personnel and affiliation deletion is rejected. Corrected malformed dollar quoting in the previous candidate. Tests remain unexecuted because PostgreSQL binaries are unavailable in the current execution environment. Remaining gates include actual schema compatibility, affiliation revision/history controls, reconciliation, effective privileges, audit and release registration.

## Fourth revision
Affiliation updates require a revision increment and actor, preserve identity and institute, and reject edits to ended records. A read-only reconciliation view flags changed institute, inactive personnel and missing current affiliation. It does not alter authorization. Named dollar delimiters replace malformed single-dollar delimiters. Tests cover stale affiliation revisions and account transfers. No tests executed; audit integration, effective privilege review and release registration remain pending.
