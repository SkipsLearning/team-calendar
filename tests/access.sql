begin;
create function pg_temp.check_it(ok boolean,reason text) returns void language plpgsql as $$
begin if ok is distinct from true then raise exception 'FAIL %',reason; end if; end$$;
create function pg_temp.denied(stmt text) returns boolean language plpgsql as $$
begin execute stmt;return false; exception when others then return true; end$$;
insert into public.profiles(id,name,role,verified,team_lead_id)
select md5(i::text)::uuid,'Участник '||i,case i when 1 then 'admin' when 2 then 'team_lead' when 4 then 'team_lead' else 'agent' end,
true,case i when 3 then md5('2')::uuid when 5 then md5('4')::uuid end from generate_series(1,5)i;
insert into auth.users select md5('login'||i)::uuid,'test'||i||'@example.invalid',now() from generate_series(1,5)i;
select pg_temp.check_it(pg_temp.denied($q$select provision_invite(md5('login1')::uuid,md5('1')::uuid,true)$q$),'sealed');
update private.migration_receipt set released_at=now();
select provision_invite(md5('login'||i)::uuid,md5(i::text)::uuid,i=1) from generate_series(1,5)i;
set local role authenticated;
select set_config('request.jwt.claim.sub',md5('login3')::uuid::text,true);
select pg_temp.check_it(my_access()->>'state'='pending' and not exists(select from profiles),'pending no access');
select pg_temp.check_it(pg_temp.denied($q$select decide_access(md5('3')::uuid,true)$q$),'no self approval');
select set_config('request.jwt.claim.sub',md5('login2')::uuid::text,true);
select my_access();
select set_config('request.jwt.claim.sub',md5('login1')::uuid::text,true);
select pg_temp.check_it(my_access()->>'state'='active','first admin');
select pg_temp.check_it((select count(*) from pending_members())=2,'queue');
select decide_access(md5('3')::uuid,true),decide_access(md5('2')::uuid,true);
select set_config('request.jwt.claim.sub',md5('login3')::uuid::text,true);
select pg_temp.check_it((select count(*) from profiles)=1,'agent sees only self');
select pg_temp.check_it((select count(*) from save_schedule_days(md5('3')::uuid,'wrong',
 '[{"date":"2027-03-10","type":"work","periods":[{"start_time":"08:15","end_time":"12:45"},{"start_time":"14:00","end_time":"18:30"}]}]'))=2,'two periods');
select pg_temp.check_it((select count(id) from schedules where status='pending')=2,'agent pending');
select pg_temp.check_it(pg_temp.denied('update schedules set status=''approved'''),'direct status');
select pg_temp.check_it(pg_temp.denied($q$select change_entries(array[1]::bigint[],'approved')$q$),'self approve');
select set_config('request.jwt.claim.sub',md5('login2')::uuid::text,true);
select pg_temp.check_it((select count(*) from profiles)=2,'team scope');
select pg_temp.check_it((select count(*) from notifications)=2,'notified');
select pg_temp.check_it(pg_temp.denied($q$select save_schedule_days(md5('5')::uuid,'x','[{"date":"2027-03-10","type":"absent"}]')$q$),'foreign team');
select change_entries(array[1,2]::bigint[],'approved');
select pg_temp.check_it(pg_temp.denied($q$select change_entries(array[1]::bigint[],'rejected')$q$),'double decision');
select set_config('request.jwt.claim.sub',md5('login3')::uuid::text,true);
select change_entries(array[1]::bigint[],'request_change','{"type":"work","periods":[{"start_time":"11:15","end_time":"17:35"}]}');
select set_config('request.jwt.claim.sub',md5('login2')::uuid::text,true);
select review_schedule_change(1,true);
select pg_temp.check_it((select count(id) from schedules where status='approved' and start_time='11:15')=1,'change ok');
select pg_temp.check_it((select count(*) from schedule_history)>=7,'history');
select pg_temp.check_it(remind_schedule_missing(array[md5('3')::uuid],date '2027-04-01')=1,'reminder');
select pg_temp.check_it(remind_schedule_missing(array[md5('3')::uuid],date '2027-04-01')=0,'no duplicate reminder');
select set_team_schedule_settings(md5('2')::uuid,false,true,true);
select set_config('request.jwt.claim.sub',md5('login3')::uuid::text,true);
select pg_temp.check_it(not exists(select id from schedules),'disabled calendar');
select set_config('request.jwt.claim.sub',md5('login1')::uuid::text,true);
select decide_access(md5('2')::uuid,false);
select set_config('request.jwt.claim.sub',md5('login2')::uuid::text,true);
select pg_temp.check_it(my_access()->>'state'='closed' and not exists(select * from profiles),'revoked');
rollback;
\echo PASS verification, scope, calendar, reminders, revocation
