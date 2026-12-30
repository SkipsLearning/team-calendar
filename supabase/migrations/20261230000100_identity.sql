-- Run only on the dedicated calendar project. Empty databases are sealed until release.
create schema private;
revoke all on schema private from public, anon, authenticated;
grant usage on schema private to authenticated;
revoke create on schema public from public, anon, authenticated;
create table private.migration_receipt (
 singleton boolean primary key default true check (singleton),
 fingerprint text, imported_at timestamptz, verified_at timestamptz, released_at timestamptz
);
insert into private.migration_receipt default values;

create table public.profiles (
 id uuid primary key default gen_random_uuid(),
 name text not null,
 role text not null default 'agent' check(role in ('agent','outsource','mentor','admin','team_lead','srkp')),
 is_admin boolean not null default false,
 team_lead_id uuid references public.profiles deferrable initially deferred,
 extra_lead_ids uuid[] not null default '{}',
 mentor_id uuid references public.profiles deferrable initially deferred,
 verified boolean not null default false, disabled boolean not null default false,
 deleted_at timestamptz, city text, metro text
);
create table private.account_links (
 account_id uuid primary key references auth.users(id) on delete cascade,
 member_id uuid not null unique references public.profiles(id),
 invited_email text not null unique,
 expires_at timestamptz not null default now()+interval '48 hours',
 claimed_at timestamptz,
 approved_at timestamptz,
 approved_by uuid references public.profiles,
 revoked_at timestamptz
);
create table private.access_log (
 id bigint generated always as identity primary key, actor uuid, member_id uuid,
 event text not null, at timestamptz not null default clock_timestamp()
);
revoke all on all tables in schema private from public, anon, authenticated;
alter table public.profiles enable row level security;
revoke all on public.profiles from public,anon,authenticated;
grant select on public.profiles to authenticated;

create function private.member_id() returns uuid language sql stable security definer
set search_path='' as $$
 select p.id from private.account_links l join auth.users u on u.id=l.account_id
 join public.profiles p on p.id=l.member_id
 where u.id=auth.uid() and u.email_confirmed_at is not null and lower(u.email)=l.invited_email
 and l.claimed_at is not null and l.approved_at is not null and l.revoked_at is null
 and p.verified and not p.disabled and p.deleted_at is null
 and exists(select from private.migration_receipt where released_at is not null)
$$;
create function private.admin() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=private.member_id() and (role='admin' or is_admin))
$$;
create function private.manager() returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles where id=private.member_id() and (role in ('admin','team_lead','srkp') or is_admin))
$$;
create function private.manages(lead uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles p where p.id=private.member_id() and
  ((p.role='team_lead' and p.id=lead) or (p.role='srkp' and
  (p.team_lead_id=lead or lead=any(p.extra_lead_ids)))))
$$;
create function private.can_manage(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select private.admin() or exists(select from public.profiles p where p.id=target and
 (private.manages(p.team_lead_id) or (p.role='team_lead' and private.manages(p.id))))
$$;
create function private.mentors(target uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select from public.profiles m join public.profiles t on t.mentor_id=m.id
 where m.id=private.member_id() and m.role='mentor' and t.id=target)
$$;
create policy directory on public.profiles for select to authenticated using (
 id=(select private.member_id()) or private.can_manage(id) or private.mentors(id)
);

-- The invite is bound to an auth account AND to a preselected local card.
-- The only bootstrap exception is an explicitly provisioned first administrator.
create function public.provision_invite(p_account uuid,p_member uuid,p_first boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare addr text; m public.profiles;
begin
 perform 1 from private.migration_receipt where released_at is not null for update;
 if not found then raise exception 'Перенос ещё не принят'; end if;
 select lower(email) into strict addr from auth.users where id=p_account;
 select * into strict m from public.profiles where id=p_member and not disabled and deleted_at is null;
 if p_first and (m.role<>'admin' or exists(select from private.access_log where event='bootstrap'))
 then raise exception 'Первый администратор уже создан или роль недопустима'; end if;
 insert into private.account_links(account_id,member_id,invited_email,approved_at)
 values(p_account,p_member,addr,case when p_first then now() end);
 insert into private.access_log(member_id,event) values(p_member,case when p_first then 'bootstrap' else 'invited' end);
end $$;
revoke execute on function public.provision_invite(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.provision_invite(uuid,uuid,boolean) to service_role;

create function public.my_access() returns jsonb language plpgsql security definer set search_path='' as $$
declare l private.account_links; mid uuid;
begin
 if not exists(select from private.migration_receipt where released_at is not null) then return '{"state":"closed"}'; end if;
 select a.* into l from private.account_links a join auth.users u on a.account_id=u.id
 where u.id=auth.uid() and lower(u.email)=a.invited_email and u.email_confirmed_at is not null
 and a.revoked_at is null and exists(select from public.profiles p where p.id=a.member_id and not p.disabled and p.deleted_at is null)
 for update of a;
 if not found or ((l.claimed_at is null or l.approved_at is null) and l.expires_at<=now()) then
  return '{"state":"closed"}';
 end if;
 if l.claimed_at is null then
  update private.account_links set claimed_at=now() where account_id=auth.uid();
 end if;
 if l.approved_at is null then return '{"state":"pending"}'; end if;
 -- Separate statement after claiming, so server-side policy functions see the new link.
 select private.member_id() into mid;
 if mid is null then return '{"state":"closed"}'; end if;
 return jsonb_build_object('state','active','id',mid);
end $$;

create function public.pending_members() returns table(id uuid,name text,role text,email text,team text)
language sql stable security definer set search_path='' as $$
 select p.id,p.name,p.role,l.invited_email,t.name
 from private.account_links l join public.profiles p on p.id=l.member_id
 left join public.profiles t on t.id=p.team_lead_id
 where private.admin() and l.approved_at is null and l.revoked_at is null and l.claimed_at is not null
 and l.expires_at>now() and not p.disabled and p.deleted_at is null
$$;
create function public.decide_access(p_member uuid,p_allow boolean) returns void
language plpgsql security definer set search_path='' as $$
declare actor uuid:=private.member_id();
begin
 if not private.admin() or actor=p_member or p_allow is null then raise exception 'Нет полномочий'; end if;
 if p_allow then
   update private.account_links l set approved_at=now(),approved_by=actor
   from auth.users u where l.member_id=p_member and l.claimed_at is not null and l.approved_at is null
   and l.revoked_at is null and l.expires_at>now() and u.id=l.account_id
   and lower(u.email)=l.invited_email and u.email_confirmed_at is not null;
   if not found then raise exception 'Заявка недоступна'; end if;
   update public.profiles set verified=true where id=p_member and not disabled and deleted_at is null;
   if not found then raise exception 'Карточка закрыта'; end if;
 else
   update private.account_links set revoked_at=now() where member_id=p_member and revoked_at is null;
   if not found then raise exception 'Нет действующей связи'; end if;
 end if;
 insert into private.access_log(actor,member_id,event) values(actor,p_member,case when p_allow then 'approved' else 'revoked' end);
end $$;
revoke execute on function public.my_access(),public.pending_members(),public.decide_access(uuid,boolean) from public,anon;
grant execute on function public.my_access(),public.pending_members(),public.decide_access(uuid,boolean) to authenticated;
