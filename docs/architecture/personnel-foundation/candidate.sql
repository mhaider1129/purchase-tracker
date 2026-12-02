-- WP1.2A candidate. Rehearse only in disposable PostgreSQL.
-- No runtime grants or application activation. Deliberately rolls back.
BEGIN;
CREATE SCHEMA wici_personnel;
REVOKE ALL ON SCHEMA wici_personnel FROM PUBLIC;
CREATE TABLE wici_personnel.personnel (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 personnel_number bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
 display_name_en text, display_name_ar text,
 preferred_name text, work_email text, work_phone text,
 status text NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','INACTIVE','ARCHIVED')),
 revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_by integer NOT NULL REFERENCES public.users(id),
 updated_by integer NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 CHECK (coalesce(length(btrim(display_name_en)),0)>0 OR coalesce(length(btrim(display_name_ar)),0)>0)
);
CREATE TABLE wici_personnel.personnel_affiliations (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 personnel_id uuid NOT NULL REFERENCES wici_personnel.personnel(id),
 institute_id integer NOT NULL REFERENCES public.institutes(id),
 employee_number text,
 engagement_type text NOT NULL CHECK (engagement_type IN ('EMPLOYEE','CONTRACTOR','CONSULTANT','VISITING','OTHER')),
 is_primary boolean NOT NULL DEFAULT false,
 valid_from date NOT NULL, valid_until date,
 status text NOT NULL DEFAULT 'PLANNED' CHECK (status IN ('PLANNED','ACTIVE','SUSPENDED','ENDED')),
 revision bigint NOT NULL DEFAULT 1 CHECK (revision > 0),
 created_by integer NOT NULL REFERENCES public.users(id),
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (valid_until IS NULL OR valid_until > valid_from),
 CHECK (status <> 'ENDED' OR valid_until IS NOT NULL)
);
CREATE INDEX personnel_affiliation_lookup ON wici_personnel.personnel_affiliations(personnel_id,institute_id);
CREATE TABLE wici_personnel.personnel_account_links (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 personnel_id uuid NOT NULL REFERENCES wici_personnel.personnel(id),
 user_id integer NOT NULL REFERENCES public.users(id),
 linked_at timestamptz NOT NULL DEFAULT now(),
 linked_by integer NOT NULL REFERENCES public.users(id),
 unlinked_at timestamptz,
 unlinked_by integer REFERENCES public.users(id),
 reason text NOT NULL CHECK (length(btrim(reason))>0),
 CHECK ((unlinked_at IS NULL) = (unlinked_by IS NULL)),
 CHECK (unlinked_at IS NULL OR unlinked_at >= linked_at)
);
CREATE UNIQUE INDEX personnel_current_account ON wici_personnel.personnel_account_links(user_id) WHERE unlinked_at IS NULL;
CREATE INDEX personnel_account_history ON wici_personnel.personnel_account_links(personnel_id);
CREATE TABLE wici_personnel.personnel_external_identifiers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 personnel_id uuid NOT NULL REFERENCES wici_personnel.personnel(id),
 institute_id integer REFERENCES public.institutes(id),
 source_system text NOT NULL CHECK (length(btrim(source_system))>0),
 external_identifier text NOT NULL CHECK (length(btrim(external_identifier))>0),
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE NULLS NOT DISTINCT (source_system,institute_id,external_identifier)
);
REVOKE ALL ON ALL TABLES IN SCHEMA wici_personnel FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA wici_personnel FROM PUBLIC;
ROLLBACK;
