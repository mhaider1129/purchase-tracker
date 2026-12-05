# Personnel Management: first development-only functional slice

PR branch: `codex/personnel-audit-validation`, base `feature/enterprise-personnel-governance`.
Never merge into master or deploy to production during evaluation.

## Delivered source
- Development-only `GET /api/personnel/context`, `GET /api/personnel?after=...&limit=...`, `POST /api/personnel`.
- React page at `/admin/personnel`, listed under Management for users with `permissions.manage`.
- Server-side authority: active account, existing `permissions.manage`, exactly the actor's existing institute.
- Independent UUID personnel identity and affiliation. No legacy user or role change.
- Transaction-bound, append-only UUID personnel event for registration.
- Fail-closed schema and database privilege checks; no browser/Supabase role grants.
- No migration auto-execution or permission auto-grant.

## Development database only
Review the Supabase project identity in the Dashboard, and inspect a backup/recovery plan first.
The separate project must be `wici-procurement-dev`. The operator manually runs
`purchase-backend/sql/operator-configuration/personnel-development-foundation.sql`
using that project's SQL Editor, **never** the rollback-only `candidate.sql`.
The installer is intended for a blank `wici_personnel` schema and fails if it already exists.
It uses a transaction and explicit PostgreSQL privilege checks. No installation was run by these commits.

Preflight prerequisite: existing `public.users` and `public.institutes`, installed `btree_gist`
and `pgcrypto`, and restricted `purchase_backend` role.

## Local environment controls
Keep production `.env` completely out of this worktree. In
`purchase-backend/.env` (ignored file), set `DATABASE_URL` for the development
Supabase project only, `JWT_SECRET` for isolated development,
`PERSONNEL_GOVERNANCE_ENABLED=true`, and
`PERSONNEL_DEV_PROJECT_REF=<20-character development Supabase project ref>`.
The project ref is the ref in a direct `db.<ref>.supabase.co` host or in the
session-pooler username `postgres.<ref>`. The server explicitly rejects the known
production ref and rejects production `NODE_ENV`. Check SSL requirements:
the existing backend defaults to SSL disabled outside `NODE_ENV=production`;
do not set `NODE_ENV=production` to make this module work.
Use a reviewed development-only TLS configuration if the Supabase connection needs it.

Start backend via `cd purchase-backend && npm run dev` and frontend via
`cd purchase-frontend && npm start` only after confirming all environment values.
Browser address: `http://localhost:3000/admin/personnel`.
Log in with a development account that has the existing `permissions.manage` permission.
Do not use production account credentials or production data.

## Verification before manual installation or browser test
1. Run `npm test -- --runInBand personnelRoutes.test.js personnelRepository.test.js personnelService.test.js personnelAuditService.test.js`.
2. Run repository database release inventory validation and frontend build.
3. Run the installer against a disposable PostgreSQL rehearsal (not production), and
   perform a real insert + audit + rollback test under the restricted runtime role.
4. Confirm the development database schema signature and browser-role privilege denial.
5. Verify unauthorized cross-institute requests return 403, and verify production feature disabled.
6. Only then install on the isolated development Supabase project and evaluate through localhost.

## Deferred
Professional catalogs, multiple professions, qualifications/credential verification,
positions and vacancies, scoped access roles, business authority, workflow eligibility,
legacy reconciliation and shadow route parity. No clinician receives clinical authority
because of registration. Existing request routing and user permissions stay authoritative.
