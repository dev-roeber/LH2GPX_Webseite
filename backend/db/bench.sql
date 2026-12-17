BEGIN;
SET LOCAL statement_timeout='100s';
INSERT INTO web1.users DEFAULT VALUES RETURNING user_id AS uid \gset
SELECT set_config('web1.user_id',:'uid',true);
SET LOCAL ROLE web1_api;
INSERT INTO web1.tracks VALUES(:'uid',:'uid');
INSERT INTO web1.segments VALUES(:'uid',:'uid',0);
\timing on
INSERT INTO web1.points
 SELECT :'uid',:'uid',0,i,'2020-01-01'::timestamptz+i*interval '1 second',
 ST_Point((i%2000)*0.001,40+i/2000*0.001,4326),NULL
 FROM generate_series(1,2000000) i;
SELECT octet_length(web1.tile(0,0,0,'2000-01-01','2030-01-01'));
SELECT octet_length(web1.tile(14,8192,6202,'2000-01-01','2030-01-01'));
ROLLBACK;
