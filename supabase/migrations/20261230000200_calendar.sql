create table public.schedules (
 id bigserial primary key, user_id uuid not null references public.profiles(id),
 user_name text, team_lead_id uuid references public.profiles(id),
 date date not null, type text not null, start_time text, end_time text,
 is_to boolean not null default false, note text, status text not null default 'pending',
 reviewed_by uuid references public.profiles(id), reviewed_at timestamptz, reviewer_note text,
 created_at timestamptz not null default now(), pending_delete boolean not null default false,
 pending_change jsonb
);
create index schedules_month on public.schedules(date,user_id);
create index schedules_owner on public.schedules(user_id,date);
create table public.schedule_history (
 id bigserial primary key, schedule_id bigint, target_user_id uuid, date date, action text not null,
 changed_by uuid, changed_by_name text, old_data jsonb, new_data jsonb, changed_at timestamptz not null default now()
);
create index history_by_member on public.schedule_history(target_user_id,date,changed_at);
create table public.notifications (
 id bigserial primary key,user_id uuid not null references public.profiles(id),
 type text not null check(type in ('schedule_pending','schedule_reminder')),
 title text,body text,payload jsonb not null default '{}',link text,read_at timestamptz,
 created_at timestamptz not null default now()
);
create index inbox on public.notifications(user_id,created_at desc);
create table public.team_schedule_settings (
 lead_id uuid primary key references public.profiles(id),schedule_enabled boolean not null default true,
 collect_enabled boolean not null default true, allow_change_after_approve boolean not null default true,
 updated_by uuid references public.profiles(id), updated_at timestamptz not null default now()
);
alter table public.schedules enable row level security;
alter table public.schedule_history enable row level security;
alter table public.notifications enable row level security;
alter table public.team_schedule_settings enable row level security;
revoke all on public.schedules, public.schedule_history, public.notifications, public.team_schedule_settings from public,anon,authenticated;
grant select on public.schedule_history, public.notifications, public.team_schedule_settings to authenticated;
grant select(id,user_id,team_lead_id,date,type,start_time,end_time,is_to,note,status,reviewed_by,reviewed_at,reviewer_note,created_at,pending_delete,pending_change) on public.schedules to authenticated;
grant update(read_at) on public.notifications to authenticated;
create function private.inbox_visible(recipient uuid,kind text,data jsonb)
returns boolean language sql stable security definer set search_path='' as $$
 select recipient=private.member_id() and case when kind='schedule_pending'
 then private.can_manage((data->>'target_user_id')::uuid) else true end
$$;
create policy inbox on public.notifications for select to authenticated using(private.inbox_visible(user_id,type,payload));
create policy read_notice on public.notifications for update to authenticated using(private.inbox_visible(user_id,type,payload));
create policy settings on public.team_schedule_settings for select to authenticated using (
 (select private.admin()) or private.manages(lead_id)
 or lead_id=(select p.team_lead_id from public.profiles p where p.id=private.member_id())
);

create or replace function private.schedule_flags(p_user_id uuid)
returns table (
    schedule_enabled           boolean,
    collect_enabled            boolean,
    allow_change_after_approve boolean
)
language sql
stable
security definer
set search_path = public, pg_temp
as $$
    select coalesce(s.schedule_enabled, true),
           coalesce(s.collect_enabled, true),
           coalesce(s.allow_change_after_approve, true)
      from (select 1) one
      left join public.profiles p on p.id = p_user_id
      left join public.team_schedule_settings s on s.lead_id = p.team_lead_id;
$$;

create or replace function public.set_team_schedule_settings(
    p_lead_id                    uuid,
    p_schedule_enabled           boolean,
    p_collect_enabled            boolean,
    p_allow_change_after_approve boolean
)
returns public.team_schedule_settings
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    prev     public.team_schedule_settings;
    res      public.team_schedule_settings;
    rejected bigint[];
begin
    if private.member_id() is null
       or not (private.admin()
               or (private.manager() and private.manages(p_lead_id))) then
        raise exception 'Настраивать график может только руководитель этой команды'
            using errcode = '42501';
    end if;
    if p_schedule_enabled is null or p_collect_enabled is null or p_allow_change_after_approve is null then
        raise exception 'Не заданы значения настроек';
    end if;
    if not exists (select 1 from public.profiles where id = p_lead_id and role = 'team_lead') then
        raise exception 'Команда не найдена';
    end if;

    select * into prev from public.team_schedule_settings where lead_id = p_lead_id for update;

    insert into public.team_schedule_settings as t
        (lead_id, schedule_enabled, collect_enabled, allow_change_after_approve, updated_by, updated_at)
    values
        (p_lead_id, p_schedule_enabled, p_collect_enabled, p_allow_change_after_approve, private.member_id(), now())
    on conflict (lead_id) do update
        set schedule_enabled           = excluded.schedule_enabled,
            collect_enabled            = excluded.collect_enabled,
            allow_change_after_approve = excluded.allow_change_after_approve,
            updated_by                 = excluded.updated_by,
            updated_at                 = excluded.updated_at
    returning * into res;

    -- График только что отключён: открытые заявки команды отклоняем.
    --   новая смена          -> 'rejected';
    --   запрос на изменение/удаление согласованной смены -> обратно 'approved'
    --   (как при отказе руководителя, смена остаётся действующей).
    if not res.schedule_enabled and coalesce(prev.schedule_enabled, true) then
        with upd as (
            update public.schedules s
               set status         = case when s.pending_delete or s.pending_change is not null
                                         then 'approved' else 'rejected' end,
                   pending_delete = false,
                   pending_change = null,
                   reviewed_by    = private.member_id(),
                   reviewed_at    = now(),
                   reviewer_note  = 'График отключён в команде'
              from public.profiles p
             where p.id = s.user_id
               and p.team_lead_id = p_lead_id
               and s.status = 'pending'
            returning s.id
        )
        select array_agg(id) into rejected from upd;

        if rejected is not null then
            update public.notifications
               set read_at = now()
             where type = 'schedule_pending'
               and read_at is null
               and payload->>'schedule_id' = any (select x::text from unnest(rejected) x);
        end if;
    end if;

    return res;
end $$;

create or replace function public.guard_schedule_review()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    was_request  boolean;
    data_changed boolean;
    is_withdraw  boolean;
    f            record;
begin
    if private.member_id() is null then
        return new;
    end if;

    if private.manager() then
        if TG_OP = 'UPDATE'
           and old.pending_change is not null
           and new.pending_change is not distinct from old.pending_change
           and new.status in ('approved', 'rejected') then
            raise exception 'Заявку на изменение смены согласуйте через review_schedule_change (обновите страницу)';
        end if;
        return new;
    end if;

    select * into f from private.schedule_flags(new.user_id);
    if not f.schedule_enabled then
        raise exception 'График отключён в вашей команде' using errcode = '42501';
    end if;

    if TG_OP = 'INSERT' then
        if not f.collect_enabled then
            raise exception 'Сбор графика отключён руководителем' using errcode = '42501';
        end if;
        new.status         := 'pending';
        new.reviewed_by    := null;
        new.reviewed_at    := null;
        new.reviewer_note  := null;
        new.pending_delete := false;
        new.pending_change := null;
        return new;
    end if;

    was_request  := old.status = 'pending' and (old.pending_delete or old.pending_change is not null);
    data_changed := (new.user_id, new.date, new.type, new.start_time, new.end_time, new.is_to)
        is distinct from (old.user_id, old.date, old.type, old.start_time, old.end_time, old.is_to);
    is_withdraw  := was_request and not data_changed
        and new.status = 'approved' and not new.pending_delete and new.pending_change is null;

    -- Отзыв своей заявки разрешён при любых флагах (ничего не меняет в графике).
    if not f.collect_enabled and not is_withdraw then
        raise exception 'Сбор графика отключён руководителем' using errcode = '42501';
    end if;

    if not f.allow_change_after_approve
       and (new.pending_delete or new.pending_change is not null)
       and (new.pending_delete, new.pending_change) is distinct from (old.pending_delete, old.pending_change) then
        raise exception 'Согласованную смену может изменить только руководитель' using errcode = '42501';
    end if;

    if (new.pending_delete or new.pending_change is not null)
       and not (old.status = 'approved' or was_request) then
        raise exception 'Запрос на изменение или удаление возможен только для согласованной смены';
    end if;

    if (old.status = 'approved' or was_request) and data_changed then
        raise exception 'Согласованную смену можно изменить только через заявку';
    end if;

    if new.status is distinct from old.status and new.status <> 'pending' then
        if not is_withdraw then
            raise exception 'Согласование смены доступно только руководителю';
        end if;
    end if;

    new.reviewed_by   := old.reviewed_by;
    new.reviewed_at   := old.reviewed_at;
    new.reviewer_note := old.reviewer_note;
    return new;
end $$;

create or replace function public.guard_schedule_delete()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    f record;
begin
    if private.member_id() is null or private.manager() then
        return old;
    end if;
    select * into f from private.schedule_flags(old.user_id);
    if not f.schedule_enabled then
        raise exception 'График отключён в вашей команде' using errcode = '42501';
    end if;
    if not f.collect_enabled then
        raise exception 'Сбор графика отключён руководителем' using errcode = '42501';
    end if;
    if old.status = 'approved' or old.pending_delete or old.pending_change is not null then
        raise exception 'Согласованную смену можно удалить только через запрос руководителю';
    end if;
    return old;
end $$;

create or replace function public.save_schedule_days(
    p_user_id   uuid,
    p_user_name text,
    p_days      jsonb
)
returns setof public.schedules
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_manager boolean := private.manager();
    f         record;
    d         jsonb;
    v_date    date;
    kind      text;
    period    jsonb;
    t_start   text;
    t_end     text;
    created   int;
    r         public.schedules;
begin
    if private.member_id() is null then
        raise exception 'Нужна авторизация';
    end if;
    if p_user_id <> private.member_id() and not private.can_manage(p_user_id) then
        raise exception 'Можно сохранить только свой график или график своей команды';
    end if;
    if not v_manager then
        select * into f from private.schedule_flags(p_user_id);
        if not f.schedule_enabled then
            raise exception 'График отключён в вашей команде' using errcode = '42501';
        end if;
        if not f.collect_enabled then
            raise exception 'Сбор графика отключён руководителем' using errcode = '42501';
        end if;
    end if;
    select name into strict p_user_name from public.profiles where id=p_user_id and verified and not disabled and deleted_at is null;
    if jsonb_typeof(p_days) <> 'array' or jsonb_array_length(p_days) = 0 then
        raise exception 'Нет дней для сохранения';
    end if;

    for d in select * from jsonb_array_elements(p_days) loop
        v_date := (d->>'date')::date;
        kind   := d->>'type';
        if kind is null or kind not in ('work', 'extra', 'absent', 'sick', 'vacation') then
            raise exception 'Некорректный тип смены: %', kind;
        end if;
        if kind = 'extra' and not v_manager then
            raise exception 'Дополнительную смену ставит руководитель';
        end if;

        perform pg_advisory_xact_lock(hashtext('schedules:' || p_user_id::text || ':' || v_date::text));
        delete from public.schedules
         where user_id = p_user_id and date = v_date and status <> 'deleted';

        created := 0;
        for period in
            select * from jsonb_array_elements(
                case when kind in ('work', 'extra') then coalesce(d->'periods', '[]'::jsonb)
                     else '[{}]'::jsonb end)
        loop
            t_start := period->>'start_time';
            t_end   := period->>'end_time';
            if kind in ('work', 'extra')
               and (t_start !~ '^\d{2}:\d{2}$' or t_end !~ '^\d{2}:\d{2}$' or t_start is null or t_end is null or t_start >= t_end or t_start >= '24:00' or t_end > '24:00' or right(t_start,2) >= '60' or right(t_end,2) >= '60') then
                raise exception 'Некорректный интервал: % – %', t_start, t_end;
            end if;
            insert into public.schedules
                (user_id, user_name, date, type, start_time, end_time, is_to, note,
                 status, reviewed_by, reviewed_at)
            values
                (p_user_id, p_user_name, v_date, kind, t_start, t_end,
                 coalesce((d->>'is_to')::boolean, false), nullif(btrim(d->>'note'), ''),
                 case when v_manager then 'approved' else 'pending' end,
                 case when v_manager then private.member_id() end,
                 case when v_manager then now() end)
            returning * into r;
            created := created + 1;
            return next r;
        end loop;
        if created = 0 then
            raise exception 'На % нет интервалов', v_date;
        end if;
    end loop;
end $$;

create or replace function public.remind_schedule_missing(
    p_user_ids uuid[],
    p_month    date
)
returns int
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    v_month text := (array['январь','февраль','март','апрель','май','июнь','июль',
                           'август','сентябрь','октябрь','ноябрь','декабрь'])[extract(month from p_month)::int]
                    || ' ' || extract(year from p_month)::int;
    v_from  uuid := private.member_id();
    v_name  text;
    sent    int := 0;
    uid     uuid;
begin
    if not private.manager() then
        raise exception 'Напоминать о графике может только руководитель';
    end if;
    select name into v_name from public.profiles where id = v_from;

    foreach uid in array coalesce(p_user_ids, '{}'::uuid[]) loop
        continue when not private.can_manage(uid);
        continue when not (select f.schedule_enabled and f.collect_enabled
                             from private.schedule_flags(uid) f);
        continue when exists (
            select 1 from public.notifications
             where user_id = uid and type = 'schedule_reminder'
               and payload->>'month' = to_char(p_month, 'YYYY-MM')
               and created_at > now() - interval '12 hours');
        insert into public.notifications (user_id, type, title, body, payload, link)
        values (
            uid, 'schedule_reminder',
            'Заполните график',
            'График на ' || v_month || ' не заполнен',
            jsonb_build_object('month', to_char(p_month, 'YYYY-MM'),
                               'from_user_id', v_from, 'from_name', v_name),
            '/schedule'
        );
        sent := sent + 1;
    end loop;
    return sent;
end $$;

create or replace function public.log_schedule_change()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare
    actor      uuid := private.member_id();
    actor_name text;
begin
    select name into actor_name from public.profiles where id = actor;

    if TG_OP = 'INSERT' then
        insert into public.schedule_history
            (schedule_id, target_user_id, date, action, changed_by, changed_by_name, old_data, new_data)
        values (NEW.id, NEW.user_id, NEW.date, 'insert', actor, actor_name, null, to_jsonb(NEW));
        return NEW;

    elsif TG_OP = 'UPDATE' then
        -- Пишем только если что-то реально поменялось.
        if to_jsonb(NEW) is distinct from to_jsonb(OLD) then
            insert into public.schedule_history
                (schedule_id, target_user_id, date, action, changed_by, changed_by_name, old_data, new_data)
            values (NEW.id, NEW.user_id, NEW.date, 'update', actor, actor_name, to_jsonb(OLD), to_jsonb(NEW));
        end if;
        return NEW;

    elsif TG_OP = 'DELETE' then
        insert into public.schedule_history
            (schedule_id, target_user_id, date, action, changed_by, changed_by_name, old_data, new_data)
        values (OLD.id, OLD.user_id, OLD.date, 'delete', actor, actor_name, to_jsonb(OLD), null);
        return OLD;
    end if;
    return null;
end $$;

create or replace function public.guard_schedule_overlap()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    clash public.schedules;
begin
    if new.status in ('deleted', 'rejected') then
        return new;
    end if;

    perform pg_advisory_xact_lock(hashtext('schedules:' || new.user_id::text || ':' || new.date::text));

    select * into clash
      from public.schedules s
     where s.user_id = new.user_id
       and s.date = new.date
       and s.id <> coalesce(new.id, -1)
       and s.status not in ('deleted', 'rejected')
       and (
             s.type not in ('work', 'extra')
          or new.type not in ('work', 'extra')
          or (s.start_time::time < new.end_time::time and new.start_time::time < s.end_time::time)
       )
     limit 1;

    if found then
        raise exception 'На % уже есть смена (% – %). Измените её в графике, а не добавляйте вторую',
            new.date, coalesce(clash.start_time, clash.type), coalesce(clash.end_time, '')
            using errcode = '23P01';
    end if;

    return new;
end $$;

create or replace function public.schedule_set_lead()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
    if TG_OP = 'UPDATE' and new.status <> 'pending' then
        return new;
    end if;
    new.team_lead_id := coalesce(
        (select p.team_lead_id from public.profiles p where p.id = new.user_id),
        new.team_lead_id
    );
    return new;
end $$;

create or replace function public.notify_schedule_pending()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    rec_user record;
    v_lead   uuid;
    v_title  text;
begin
    if NEW.status <> 'pending' then return NEW; end if;
    if TG_OP = 'UPDATE' and OLD.status = 'pending' then return NEW; end if;

    v_lead := coalesce(
        (select p.team_lead_id from public.profiles p where p.id = NEW.user_id),
        NEW.team_lead_id
    );
    v_title := case
        when NEW.pending_change is not null then 'Заявка на изменение смены'
        when NEW.pending_delete then 'Заявка на удаление смены'
        else 'Новая смена на проверку'
    end;

    for rec_user in
        select id from public.profiles
        where exists (select from private.account_links a where a.member_id=profiles.id and a.approved_at is not null and a.revoked_at is null) and verified = true and coalesce(disabled, false) = false
          and deleted_at is null
          and (
                (role = 'admin' or coalesce(is_admin, false))
             or (role in ('team_lead', 'srkp')
                 and (id = v_lead
                      or team_lead_id = v_lead
                      or v_lead = any(coalesce(extra_lead_ids, '{}'::uuid[]))))
          )
    loop
        if rec_user.id = NEW.user_id then continue; end if;
        insert into public.notifications (user_id, type, title, body, payload, link)
        values (
            rec_user.id, 'schedule_pending',
            v_title,
            coalesce(NEW.user_name, 'Сотрудник') || ' • ' || NEW.date,
            jsonb_build_object('schedule_id', NEW.id, 'target_user_id', NEW.user_id, 'date', NEW.date),
            '/notifications'
        );
    end loop;
    return NEW;
end $$;

create or replace function public.review_schedule_change(
    p_id      bigint,
    p_approve boolean,
    p_note    text default null
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
    req     public.schedules;
    change  jsonb;
    kind    text;
    period  jsonb;
    t_start text;
    t_end   text;
    created int := 0;
begin
    if not private.manager() then
        raise exception 'Согласование смены доступно только руководителю';
    end if;

    select * into req
      from public.schedules
     where id = p_id and status = 'pending' and pending_change is not null
     for update;
    if not found then
        raise exception 'Заявка на изменение не найдена или уже обработана';
    end if;

    if not private.can_manage(req.user_id) then
        raise exception 'Можно согласовывать графики только сотрудников своей команды';
    end if;

    if not p_approve then
        update public.schedules
           set status = 'approved', pending_change = null, pending_delete = false,
               reviewed_by = private.member_id(), reviewed_at = now(),
               reviewer_note = nullif(btrim(p_note), '')
         where id = p_id;
        return;
    end if;

    change := req.pending_change;
    kind   := change->>'type';
    if kind is null or kind not in ('work', 'extra', 'absent', 'sick', 'vacation') then
        raise exception 'Некорректный тип смены в заявке';
    end if;

    update public.schedules
       set status = 'deleted', pending_change = null, pending_delete = false,
           reviewed_by = private.member_id(), reviewed_at = now(), reviewer_note = null
     where user_id = req.user_id and date = req.date and status <> 'deleted';

    if kind in ('work', 'extra') then
        for period in select * from jsonb_array_elements(coalesce(change->'periods', '[]'::jsonb)) loop
            t_start := period->>'start_time';
            t_end   := period->>'end_time';
            if t_start !~ '^\d{2}:\d{2}$' or t_end !~ '^\d{2}:\d{2}$' or t_start is null or t_end is null or t_start >= t_end or t_start >= '24:00' or t_end > '24:00' or right(t_start,2) >= '60' or right(t_end,2) >= '60' then
                raise exception 'Некорректный интервал в заявке: % – %', t_start, t_end;
            end if;
            insert into public.schedules
                (user_id, user_name, team_lead_id, date, type, start_time, end_time,
                 is_to, note, status, reviewed_by, reviewed_at)
            values
                (req.user_id, req.user_name, req.team_lead_id, req.date, kind, t_start, t_end,
                 coalesce((change->>'is_to')::boolean, false), nullif(change->>'note', ''),
                 'approved', private.member_id(), now());
            created := created + 1;
        end loop;
        if created = 0 then
            raise exception 'В заявке нет интервалов';
        end if;
    else
        insert into public.schedules
            (user_id, user_name, team_lead_id, date, type, start_time, end_time,
             is_to, note, status, reviewed_by, reviewed_at)
        values
            (req.user_id, req.user_name, req.team_lead_id, req.date, kind, null, null,
             coalesce((change->>'is_to')::boolean, false), nullif(change->>'note', ''),
             'approved', private.member_id(), now());
    end if;
end $$;
