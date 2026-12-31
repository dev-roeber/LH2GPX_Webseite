BEGIN;
INSERT INTO web1.users VALUES ('00000000-0000-0000-0000-0000000000f1'),('00000000-0000-0000-0000-0000000000f2');
SET LOCAL ROLE web1_api;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000f1';
INSERT INTO web1.notices(user_id,key,title) VALUES(web1.tenant(),'memory:2026-12-31','Heute vor einem Jahr');
INSERT INTO web1.imports(user_id,id,size,name) VALUES(web1.tenant(),'00000000-0000-0000-0000-0000000000f3',1,'Tour.gpx');
UPDATE web1.imports SET state='done' WHERE id='00000000-0000-0000-0000-0000000000f3';
DO $$ BEGIN
 IF (SELECT body FROM web1.notices WHERE key='import:00000000-0000-0000-0000-0000000000f3:done')<>'Tour.gpx ist jetzt in deinem Webkonto.'
  THEN RAISE EXCEPTION 'import without notice'; END IF;
END $$;
DO $$ BEGIN
 INSERT INTO web1.notices(user_id,key,title) VALUES('00000000-0000-0000-0000-0000000000f2','memory:2026-12-31','x');
 RAISE EXCEPTION 'write leak';
EXCEPTION WHEN insufficient_privilege THEN NULL;
END $$;
SET LOCAL web1.user_id='00000000-0000-0000-0000-0000000000f2';
DO $$ BEGIN
 IF EXISTS(SELECT FROM web1.notices) THEN RAISE EXCEPTION 'read leak'; END IF;
END $$;
ROLLBACK;
