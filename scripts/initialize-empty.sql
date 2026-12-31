\set ON_ERROR_STOP on
-- Dedicated owner database only. No imports, resets, credentials, users or privileges are created.
begin;
set local lock_timeout = '4s';
set local statement_timeout = '20s';
lock table private.migration_receipt, private.account_links, private.access_log,
 public.profiles, public.schedules, public.schedule_history, public.notifications,
 public.team_schedule_settings in share row exclusive mode;
do $init$
begin
 if not exists(select from private.migration_receipt
   where singleton and fingerprint is null and imported_at is null and verified_at is null and released_at is null) then
   raise exception 'Calendar already initialized or incompatible. Stop without changing anything.';
 end if;
 if exists(select from auth.users)
    or exists(select from public.profiles) or exists(select from public.schedules)
    or exists(select from public.schedule_history) or exists(select from public.notifications)
    or exists(select from public.team_schedule_settings)
    or exists(select from private.account_links) or exists(select from private.access_log) then
   raise exception 'Non-empty instance. Use a new dedicated database.';
 end if;
 if exists(select from pg_class where relnamespace='public'::regnamespace
       and relname in ('profiles','schedules','schedule_history','notifications','team_schedule_settings')
       and not relrowsecurity) or to_regprocedure('public.my_access()') is null
       or to_regprocedure('public.change_entries(bigint[],text,jsonb,text)') is null then
   raise exception 'Incomplete schema or missing row-level security';
 end if;
 update private.migration_receipt set released_at=clock_timestamp() where singleton;
end $init$;
commit;
\echo Empty calendar initialized. Provision the owner separately.
