-- DEVELOPMENT PROJECT ONLY. Manual opt-in; not part of automated migration plans.
-- Verify this is wici-procurement-dev; never execute against production.
-- Review the project identity and backup before running.
BEGIN;
SET LOCAL lock_timeout='3s';
SET LOCAL statement_timeout='60s';
DO $personnel_preflight$
BEGIN
 IF to_regnamespace('wici_personnel') IS NOT NULL THEN
  RAISE EXCEPTION 'PERSONNEL_ALREADY_INSTALLED: inspect, never replay';
 END IF;
 IF to_regclass('public.users') IS NULL OR to_regclass('public.institutes') IS NULL THEN
  RAISE EXCEPTION 'PERSONNEL_PREREQUISITES_MISSING';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname='btree_gist')
 OR NOT EXISTS(SELECT 1 FROM pg_extension WHERE extname='pgcrypto') THEN
  RAISE EXCEPTION 'PERSONNEL_REQUIRED_EXTENSION_MISSING';
 END IF;
 IF NOT EXISTS(SELECT 1 FROM pg_roles WHERE rolname='purchase_backend' AND rolcanlogin) THEN
  RAISE EXCEPTION 'PERSONNEL_RUNTIME_ROLE_MISSING';
 END IF;
END $personnel_preflight$;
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
-- Require btree_gist in the disposable rehearsal database.
-- btree_gist verified installed in preflight.
ALTER TABLE wici_personnel.personnel_affiliations
 ADD CONSTRAINT primary_affiliation_period EXCLUDE USING gist
 (personnel_id WITH =, daterange(valid_from,valid_until,'[)') WITH &&)
 WHERE (is_primary);
CREATE UNIQUE INDEX personnel_employee_number
 ON wici_personnel.personnel_affiliations(institute_id,lower(btrim(employee_number)))
 WHERE employee_number IS NOT NULL;
ALTER TABLE wici_personnel.personnel_affiliations
 ADD CHECK (employee_number IS NULL OR length(btrim(employee_number))>0);
CREATE FUNCTION wici_personnel.guard_identity() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
 IF NEW.id IS DISTINCT FROM OLD.id OR NEW.personnel_number IS DISTINCT FROM OLD.personnel_number
 OR NEW.created_by IS DISTINCT FROM OLD.created_by OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
  RAISE EXCEPTION 'Personnel identity is immutable' USING ERRCODE='23514';
 END IF;
 IF NEW.revision <> OLD.revision+1 THEN
  RAISE EXCEPTION 'Revision must advance by one' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $body$;
CREATE TRIGGER guard_identity BEFORE UPDATE ON wici_personnel.personnel
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.guard_identity();
CREATE FUNCTION wici_personnel.guard_account_history() RETURNS trigger LANGUAGE plpgsql AS $body$
BEGIN
 IF TG_OP='DELETE' THEN RAISE EXCEPTION 'Account history cannot be deleted' USING ERRCODE='23514'; END IF;
 IF OLD.unlinked_at IS NOT NULL OR NEW.unlinked_at IS NULL OR
 (to_jsonb(NEW)-ARRAY['unlinked_at','unlinked_by']) IS DISTINCT FROM
 (to_jsonb(OLD)-ARRAY['unlinked_at','unlinked_by']) THEN
 RAISE EXCEPTION 'Account history is immutable except for unlinking' USING ERRCODE='23514';
 END IF;
 RETURN NEW;
END $body$;
CREATE TRIGGER guard_account_history BEFORE UPDATE OR DELETE ON wici_personnel.personnel_account_links
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.guard_account_history();
-- Capture institute at linkage; later user transfers do not rewrite history.
ALTER TABLE wici_personnel.personnel_account_links
 ADD COLUMN institute_id integer NOT NULL REFERENCES public.institutes(id);
CREATE FUNCTION wici_personnel.check_account_link() RETURNS trigger LANGUAGE plpgsql AS $link$
DECLARE account_institute integer;
BEGIN
 SELECT institute_id INTO account_institute FROM public.users WHERE id=NEW.user_id FOR SHARE;
 IF account_institute IS NULL OR account_institute IS DISTINCT FROM NEW.institute_id THEN
  RAISE EXCEPTION 'Account institute mismatch' USING ERRCODE='23514';
 END IF;
 PERFORM 1 FROM wici_personnel.personnel WHERE id=NEW.personnel_id AND status='ACTIVE' FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Active personnel required' USING ERRCODE='23514'; END IF;
 PERFORM 1 FROM wici_personnel.personnel_affiliations
 WHERE personnel_id=NEW.personnel_id AND institute_id=NEW.institute_id
 AND status='ACTIVE' AND daterange(valid_from,valid_until,'[)') @> CURRENT_DATE
 FOR SHARE;
 IF NOT FOUND THEN RAISE EXCEPTION 'Current active affiliation required' USING ERRCODE='23514'; END IF;
 IF NEW.unlinked_at IS NOT NULL THEN RAISE EXCEPTION 'New links must be current' USING ERRCODE='23514'; END IF;
 RETURN NEW;
END $link$;
CREATE TRIGGER check_account_link BEFORE INSERT ON wici_personnel.personnel_account_links
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.check_account_link();
CREATE FUNCTION wici_personnel.prevent_delete() RETURNS trigger LANGUAGE plpgsql AS $guard$
BEGIN
 RAISE EXCEPTION 'Personnel records must be retained' USING ERRCODE='23514';
END $guard$;
CREATE TRIGGER retain_personnel BEFORE DELETE ON wici_personnel.personnel
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.prevent_delete();
CREATE TRIGGER retain_affiliation BEFORE DELETE ON wici_personnel.personnel_affiliations
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.prevent_delete();
ALTER TABLE wici_personnel.personnel_affiliations
 ADD COLUMN updated_by integer REFERENCES public.users(id),
 ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE FUNCTION wici_personnel.guard_affiliation() RETURNS trigger LANGUAGE plpgsql AS $aff$
BEGIN
 IF (NEW.id,NEW.personnel_id,NEW.institute_id,NEW.created_by,NEW.created_at)
 IS DISTINCT FROM (OLD.id,OLD.personnel_id,OLD.institute_id,OLD.created_by,OLD.created_at)
 OR OLD.status='ENDED' OR NEW.revision<>OLD.revision+1 OR NEW.updated_by IS NULL THEN
 RAISE EXCEPTION 'Invalid affiliation revision' USING ERRCODE='23514';
 END IF;
 NEW.updated_at=clock_timestamp();
 RETURN NEW;
END $aff$;
CREATE TRIGGER guard_affiliation BEFORE UPDATE ON wici_personnel.personnel_affiliations
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.guard_affiliation();
CREATE VIEW wici_personnel.account_reconciliation AS
 SELECT l.id AS link_id,l.personnel_id,l.user_id,l.institute_id,
 CASE WHEN u.institute_id IS DISTINCT FROM l.institute_id THEN 'INSTITUTE_CHANGED'
 WHEN p.status<>'ACTIVE' THEN 'PERSONNEL_INACTIVE'
 WHEN NOT EXISTS (SELECT 1 FROM wici_personnel.personnel_affiliations a
 WHERE a.personnel_id=l.personnel_id AND a.institute_id=l.institute_id
 AND a.status='ACTIVE' AND daterange(a.valid_from,a.valid_until,'[)') @> CURRENT_DATE)
 THEN 'AFFILIATION_MISSING' ELSE 'CONSISTENT' END AS reconciliation_status
 FROM wici_personnel.personnel_account_links l
 JOIN public.users u ON u.id=l.user_id
 JOIN wici_personnel.personnel p ON p.id=l.personnel_id
 WHERE l.unlinked_at IS NULL;
REVOKE ALL ON wici_personnel.account_reconciliation FROM PUBLIC;
CREATE TABLE wici_personnel.personnel_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 personnel_id uuid NOT NULL REFERENCES wici_personnel.personnel(id),
 institute_id integer NOT NULL REFERENCES public.institutes(id),
 actor_id integer NOT NULL REFERENCES public.users(id),
 action text NOT NULL CHECK (length(btrim(action))>0),
 reason text NOT NULL CHECK (length(btrim(reason)) BETWEEN 10 AND 500),
 after_data jsonb NOT NULL CHECK (jsonb_typeof(after_data)='object'),
 created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX personnel_event_history ON wici_personnel.personnel_events(personnel_id,created_at,id);
CREATE TRIGGER retain_personnel_event BEFORE UPDATE OR DELETE ON wici_personnel.personnel_events
 FOR EACH ROW EXECUTE FUNCTION wici_personnel.prevent_delete();
REVOKE ALL ON wici_personnel.personnel_events FROM PUBLIC;

-- Only the registration and directory privileges are activated in this slice.
REVOKE ALL ON ALL FUNCTIONS IN SCHEMA wici_personnel FROM PUBLIC;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA wici_personnel FROM PUBLIC;
GRANT USAGE ON SCHEMA wici_personnel TO purchase_backend;
GRANT SELECT ON wici_personnel.personnel,wici_personnel.personnel_affiliations TO purchase_backend;
GRANT INSERT ON wici_personnel.personnel,wici_personnel.personnel_affiliations,wici_personnel.personnel_events TO purchase_backend;
GRANT USAGE,SELECT ON ALL SEQUENCES IN SCHEMA wici_personnel TO purchase_backend;
-- INSERT ... RETURNING id requires column-level SELECT without granting event history reads.
GRANT SELECT(id) ON wici_personnel.personnel_events TO purchase_backend;
DO $acl_check$
DECLARE browser text;
BEGIN
 FOREACH browser IN ARRAY ARRAY['anon','authenticated'] LOOP
  IF EXISTS(SELECT 1 FROM pg_roles WHERE rolname=browser) THEN
   EXECUTE format('REVOKE ALL ON SCHEMA wici_personnel FROM %I',browser);
   EXECUTE format('REVOKE ALL ON ALL TABLES IN SCHEMA wici_personnel FROM %I',browser);
   EXECUTE format('REVOKE ALL ON ALL SEQUENCES IN SCHEMA wici_personnel FROM %I',browser);
   EXECUTE format('REVOKE ALL ON ALL FUNCTIONS IN SCHEMA wici_personnel FROM %I',browser);
   IF has_schema_privilege(browser,'wici_personnel','USAGE,CREATE')
    OR has_table_privilege(browser,'wici_personnel.personnel','SELECT,INSERT,UPDATE,DELETE')
    OR has_table_privilege(browser,'wici_personnel.personnel_events','SELECT,INSERT,UPDATE,DELETE') THEN
     RAISE EXCEPTION 'PERSONNEL_BROWSER_INHERITED_ACCESS_FORBIDDEN';
   END IF;
  END IF;
 END LOOP;
 IF has_schema_privilege('purchase_backend','wici_personnel','CREATE')
 OR has_table_privilege('purchase_backend','wici_personnel.personnel','UPDATE,DELETE,TRUNCATE,TRIGGER')
 OR has_table_privilege('purchase_backend','wici_personnel.personnel_events','SELECT,UPDATE,DELETE,TRUNCATE,TRIGGER')
 OR NOT has_table_privilege('purchase_backend','wici_personnel.personnel','SELECT')
 OR NOT has_table_privilege('purchase_backend','wici_personnel.personnel','INSERT')
 OR NOT has_table_privilege('purchase_backend','wici_personnel.personnel_affiliations','SELECT')
 OR NOT has_table_privilege('purchase_backend','wici_personnel.personnel_affiliations','INSERT')
 OR NOT has_table_privilege('purchase_backend','wici_personnel.personnel_events','INSERT')
 OR NOT has_column_privilege('purchase_backend','wici_personnel.personnel_events','id','SELECT') THEN
   RAISE EXCEPTION 'PERSONNEL_RUNTIME_PRIVILEGE_MISMATCH';
 END IF;
END $acl_check$;
COMMIT;
