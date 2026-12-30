create function private.may_read(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select (target=private.member_id() and ((select schedule_enabled from private.schedule_flags(target)) or private.manager()))
 or private.can_manage(target) or private.mentors(target)
$$;
create policy calendar on public.schedules for select to authenticated using(private.may_read(user_id));
create policy history on public.schedule_history for select to authenticated using(private.may_read(target_user_id));

create trigger check_entry before insert or update on public.schedules for each row execute function public.guard_schedule_review();
create trigger check_delete before delete on public.schedules for each row execute function public.guard_schedule_delete();
create trigger assign_lead before insert or update of status on public.schedules for each row execute function public.schedule_set_lead();
create trigger prevent_overlap before insert or update of user_id,date,type,start_time,end_time on public.schedules for each row execute function public.guard_schedule_overlap();
create trigger audit after insert or update or delete on public.schedules for each row execute function public.log_schedule_change();
create trigger pending after insert or update on public.schedules for each row execute function public.notify_schedule_pending();

-- Only these transitions can be requested by the client. All writes use the linked local actor.
create function public.change_entries(p_ids bigint[],p_action text,p_change jsonb default null,p_note text default null)
returns integer language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.member_id(); s public.schedules; n int:=0;
begin
 if actor is null or coalesce(cardinality(p_ids),0)=0 then raise exception 'Нет доступа или записей'; end if;
 for s in select * from public.schedules where id=any(p_ids) order by id for update loop
   if actor<>s.user_id and not private.can_manage(s.user_id) then raise exception 'Чужая команда'; end if;
   if p_action='remove' then
     delete from public.schedules where id=s.id;
   elsif p_action='withdraw' and actor=s.user_id and s.status='pending' and (s.pending_delete or s.pending_change is not null) then
     update public.schedules set status='approved',pending_delete=false,pending_change=null where id=s.id;
   elsif p_action in ('request_delete','request_change') and actor=s.user_id
     and (s.status='approved' or s.pending_delete or s.pending_change is not null) then
     if p_action='request_change' and (p_change is null or jsonb_typeof(p_change) is distinct from 'object'
       or coalesce(p_change->>'type','') not in ('work','extra','absent','vacation')
       or (p_change->>'type'='extra' and s.type<>'extra' and not private.manager())
       or p_change - array['type','is_to','periods','note'] <> '{}'::jsonb)
     then raise exception 'Неверная заявка'; end if;
     update public.schedules set status='pending', pending_delete=p_action='request_delete',
       pending_change=case when p_action='request_change' then p_change end where id=s.id;
   elsif p_action in ('approved','rejected','deleted') and private.can_manage(s.user_id)
         and s.status='pending' and s.pending_change is null then
     if (s.pending_delete and p_action='rejected') or (not s.pending_delete and p_action='deleted')
       then raise exception 'Запрос изменился'; end if;
     update public.schedules set status=p_action,pending_delete=false,reviewed_by=actor,
       reviewed_at=clock_timestamp(), reviewer_note=nullif(btrim(p_note),'') where id=s.id;
   else
     raise exception 'Запись изменилась или действие запрещено';
   end if;
   n:=n+1;
 end loop;
 if n<>cardinality(p_ids) then raise exception 'Состав записей изменился'; end if;
 return n;
end $$;
revoke execute on function public.change_entries(bigint[],text,jsonb,text),
 public.set_team_schedule_settings(uuid,boolean,boolean,boolean), public.save_schedule_days(uuid,text,jsonb),
 public.remind_schedule_missing(uuid[],date), public.review_schedule_change(bigint,boolean,text)
 from public,anon;
grant execute on function public.change_entries(bigint[],text,jsonb,text),
 public.set_team_schedule_settings(uuid,boolean,boolean,boolean), public.save_schedule_days(uuid,text,jsonb),
 public.remind_schedule_missing(uuid[],date), public.review_schedule_change(bigint,boolean,text) to authenticated;
revoke execute on function public.guard_schedule_review(),public.guard_schedule_delete(), public.guard_schedule_overlap(),
 public.schedule_set_lead(),public.log_schedule_change(),public.notify_schedule_pending() from public,anon,authenticated;
revoke all on all functions in schema private from public,anon;
grant execute on function private.member_id(), private.admin(), private.can_manage(uuid),private.mentors(uuid),
 private.manages(uuid), private.inbox_visible(uuid,text,jsonb), private.may_read(uuid) to authenticated;
