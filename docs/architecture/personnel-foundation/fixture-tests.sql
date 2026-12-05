-- psql only; run from this directory against a disposable PostgreSQL 17 database.
\set ON_ERROR_STOP on
-- Build fixtures and candidate in a single transaction using the runner.
DO $fixture$
DECLARE p uuid; q uuid; a uuid; l uuid; event_id uuid;
BEGIN
 INSERT INTO wici_personnel.personnel(display_name_en,created_by,updated_by) VALUES ('Fixture A',1,1) RETURNING id INTO p;
 INSERT INTO wici_personnel.personnel(display_name_ar,created_by,updated_by) VALUES ('Fixture B',1,1) RETURNING id INTO q;
 BEGIN
 INSERT INTO wici_personnel.personnel(display_name_en,created_by,updated_by) VALUES (' ',1,1);
 RAISE EXCEPTION 'blank name accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO wici_personnel.personnel_affiliations(personnel_id,institute_id,employee_number,engagement_type,is_primary,valid_from,valid_until,created_by)
 VALUES(p,1,'E1','EMPLOYEE',true,'2026-01-01','2027-01-01',1) RETURNING id INTO a;
 BEGIN
 INSERT INTO wici_personnel.personnel_affiliations(personnel_id,institute_id,engagement_type,is_primary,valid_from,created_by)
 VALUES(p,2,'EMPLOYEE',true,'2026-06-01',1);
 RAISE EXCEPTION 'overlap accepted';
 EXCEPTION WHEN exclusion_violation THEN NULL; END;
 INSERT INTO wici_personnel.personnel_affiliations(personnel_id,institute_id,engagement_type,is_primary,valid_from,created_by)
 VALUES(p,2,'EMPLOYEE',true,'2027-01-01',1);
 BEGIN
 INSERT INTO wici_personnel.personnel_affiliations(personnel_id,institute_id,employee_number,engagement_type,valid_from,created_by)
 VALUES(q,1,' e1 ','EMPLOYEE','2026-01-01',1);
 RAISE EXCEPTION 'duplicate employee number accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 UPDATE wici_personnel.personnel_affiliations SET status='ACTIVE',revision=2,updated_by=1 WHERE id=a;
 INSERT INTO wici_personnel.personnel_affiliations(personnel_id,institute_id,engagement_type,status,valid_from,created_by)
 VALUES(p,1,'EMPLOYEE','ACTIVE',CURRENT_DATE,1),(q,1,'EMPLOYEE','ACTIVE',CURRENT_DATE,1);
 BEGIN
 INSERT INTO wici_personnel.personnel_account_links(personnel_id,user_id,institute_id,linked_by,reason) VALUES(p,1,2,1,'wrong institute');
 RAISE EXCEPTION 'wrong institute accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO wici_personnel.personnel_account_links(personnel_id,user_id,institute_id,linked_by,reason) VALUES(p,1,1,1,'fixture') RETURNING id INTO l;
 BEGIN
 INSERT INTO wici_personnel.personnel_account_links(personnel_id,user_id,institute_id,linked_by,reason) VALUES(q,1,1,1,'fixture');
 RAISE EXCEPTION 'duplicate account accepted';
 EXCEPTION WHEN unique_violation THEN NULL; END;
 BEGIN
 UPDATE wici_personnel.personnel SET display_name_en='Changed' WHERE id=p;
 RAISE EXCEPTION 'stale revision accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE wici_personnel.personnel SET display_name_en='Changed',revision=2 WHERE id=p;
 IF NOT EXISTS (SELECT 1 FROM wici_personnel.account_reconciliation WHERE link_id=l AND reconciliation_status='CONSISTENT') THEN
 RAISE EXCEPTION 'expected consistent link'; END IF;
 UPDATE public.users SET institute_id=2 WHERE id=1;
 IF NOT EXISTS (SELECT 1 FROM wici_personnel.account_reconciliation WHERE link_id=l AND reconciliation_status='INSTITUTE_CHANGED') THEN
 RAISE EXCEPTION 'transfer not detected'; END IF;
 UPDATE public.users SET institute_id=1 WHERE id=1;
 BEGIN
 UPDATE wici_personnel.personnel_affiliations SET status='SUSPENDED' WHERE id=a;
 RAISE EXCEPTION 'stale affiliation revision accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 UPDATE wici_personnel.personnel_account_links SET unlinked_at=now(),unlinked_by=1 WHERE id=l;
 BEGIN
 UPDATE wici_personnel.personnel_account_links SET reason='changed' WHERE id=l;
 RAISE EXCEPTION 'historical change accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
 DELETE FROM wici_personnel.personnel_affiliations WHERE id=a;
 RAISE EXCEPTION 'affiliation deletion accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 INSERT INTO wici_personnel.personnel_events(personnel_id,institute_id,actor_id,action,reason,after_data)
 VALUES(p,1,1,'PERSONNEL_REGISTERED','Fixture registration','{}') RETURNING id INTO event_id;
 BEGIN
 UPDATE wici_personnel.personnel_events SET reason='Changed reason' WHERE id=event_id;
 RAISE EXCEPTION 'audit update accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
 BEGIN
 DELETE FROM wici_personnel.personnel_events WHERE id=event_id;
 RAISE EXCEPTION 'audit deletion accepted';
 EXCEPTION WHEN check_violation THEN NULL; END;
END $fixture$;
