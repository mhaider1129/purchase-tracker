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

## Local browser testing

Use the development project `bcvfosxcyvarieiinovo` with the rehearsed personnel schema and grants already installed by the database owner. The backend also runs its normal application schema readiness checks before listening. Use the schema profile that matches the development database: the default is the canonical contract, and `DB_RELEASE_SCHEMA_PROFILE=wici-2026-11` selects the WICI observed profile only for a database prepared for that profile.

Set these values in the ignored `purchase-backend/.env`:

```dotenv
NODE_ENV=development
HOST=127.0.0.1
PORT=5000
CORS_ALLOWED_ORIGINS=http://localhost:3000
RUNTIME_BACKGROUND_WORKERS_ENABLED=false
PERSONNEL_GOVERNANCE_ENABLED=true
PERSONNEL_DEV_PROJECT_REF=bcvfosxcyvarieiinovo
DB_RUNTIME_ROLE=purchase_backend
JWT_SECRET=<development-only-secret>
DATABASE_URL=postgresql://purchase_backend:<URL-encoded-development-password>@db.bcvfosxcyvarieiinovo.supabase.co:5432/postgres
```

For the Supabase **session pooler**, replace only `DATABASE_URL`:

```dotenv
DATABASE_URL=postgresql://purchase_backend.bcvfosxcyvarieiinovo:<URL-encoded-development-password>@<development-session-pooler-host>:5432/postgres
```

Copy the session pooler hostname from the development project's Connect panel. Both modes use the `purchase_backend` login and verify the server certificate and hostname. Supply the development role's password with reserved URL characters percent-encoded. Omit query parameters, including `sslmode`, and fragments. Leave `PGOPTIONS`, `PGREPLICATION`, and `NODE_TLS_REJECT_UNAUTHORIZED` unset. If a trusted CA is needed by your local Node installation, point `NODE_EXTRA_CA_CERTS` to a trusted PEM file **before launching Node**. If testing storage elsewhere in the development app, use `SUPABASE_URL=https://bcvfosxcyvarieiinovo.supabase.co` and development-only storage credentials on the backend.

Set these values in the ignored `purchase-frontend/.env.local`:

```dotenv
HOST=localhost
PORT=3000
REACT_APP_API_BASE_URL=http://127.0.0.1:5000/api
```

Run `npm run dev` in `purchase-backend` and `npm start` in `purchase-frontend`. Sign in through [the local Personnel Management route](http://localhost:3000/admin/personnel) with an active development account with `permissions.manage` and an institute assignment. Context, listings, and registrations use the actor's institute. A POST for another institute returns `403 PERSONNEL_SCOPE_DENIED` before writing personnel, affiliation, or audit rows.

## Deferred
Professional catalogs, multiple professions, qualifications/credential verification,
positions and vacancies, scoped access roles, business authority, workflow eligibility,
legacy reconciliation and shadow route parity. No clinician receives clinical authority
because of registration. Existing request routing and user permissions stay authoritative.
