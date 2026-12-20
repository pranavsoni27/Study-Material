create table if not exists public.account_devices (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  device_id text not null,
  last_seen_at timestamptz not null default now(),
  expires_at timestamptz not null,
  primary key (user_id, session_id),
  unique (user_id, device_id),
  constraint account_devices_device_id_length check (char_length(device_id) between 16 and 100)
);

create index if not exists account_devices_expiry_idx
  on public.account_devices (user_id, expires_at);

create table if not exists public.revoked_account_sessions (
  user_id uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null,
  revoked_at timestamptz not null default now(),
  primary key (user_id, session_id)
);

create table if not exists public.study_state (
  user_id uuid primary key references auth.users (id) on delete cascade,
  state jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_allowlist (
  email text primary key check (email = lower(email)),
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

alter table public.account_devices enable row level security;
alter table public.revoked_account_sessions enable row level security;
alter table public.study_state enable row level security;
alter table public.admin_allowlist enable row level security;

create or replace function public.has_active_account_device()
returns boolean
language sql
stable
security definer
set search_path = public, auth
as $$
  select exists (
    select 1
    from public.account_devices d
    where d.user_id = auth.uid()
      and d.session_id::text = (auth.jwt() ->> 'session_id')
      and d.expires_at > now()
  );
$$;

revoke all on function public.has_active_account_device() from public, anon;
grant execute on function public.has_active_account_device() to authenticated;

drop policy if exists "active devices can read own study state" on public.study_state;
drop policy if exists "active devices can create own study state" on public.study_state;
drop policy if exists "active devices can update own study state" on public.study_state;

create policy "active devices can read own study state"
  on public.study_state for select to authenticated
  using (user_id = auth.uid() and public.has_active_account_device());

create policy "active devices can create own study state"
  on public.study_state for insert to authenticated
  with check (user_id = auth.uid() and public.has_active_account_device());

create policy "active devices can update own study state"
  on public.study_state for update to authenticated
  using (user_id = auth.uid() and public.has_active_account_device())
  with check (user_id = auth.uid() and public.has_active_account_device());

grant select, insert, update on public.study_state to authenticated;
revoke all on public.account_devices, public.revoked_account_sessions, public.admin_allowlist from anon, authenticated;

create or replace function public.manage_account_device(
  p_user_id uuid,
  p_session_id uuid,
  p_device_id text,
  p_action text
)
returns jsonb
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  existing_expiry timestamptz;
  active_device_id text;
  active_count integer;
  expiry timestamptz;
begin
  if p_user_id is null or p_session_id is null then
    raise exception 'User and session are required.';
  end if;
  if p_action not in ('register', 'touch', 'logout') then
    raise exception 'Unsupported device action.';
  end if;
  if p_action <> 'logout' and (p_device_id is null or char_length(p_device_id) not between 16 and 100) then
    raise exception 'A valid device ID is required.';
  end if;

  perform pg_advisory_xact_lock(hashtext(p_user_id::text)::bigint);

  if p_action = 'logout' then
    insert into public.revoked_account_sessions (user_id, session_id)
      values (p_user_id, p_session_id)
      on conflict (user_id, session_id) do nothing;
    delete from public.account_devices
    where user_id = p_user_id and session_id = p_session_id;
    return jsonb_build_object('allowed', true);
  end if;

  if exists (
    select 1 from public.revoked_account_sessions r
    where r.user_id = p_user_id and r.session_id = p_session_id
  ) then
    return jsonb_build_object('allowed', false, 'code', 'SESSION_REVOKED');
  end if;

  select d.expires_at
    into existing_expiry
    from public.account_devices d
    where d.user_id = p_user_id and d.session_id = p_session_id
    for update;

  if found then
    if existing_expiry <= now() then
      insert into public.revoked_account_sessions (user_id, session_id)
        values (p_user_id, p_session_id)
        on conflict (user_id, session_id) do nothing;
      delete from public.account_devices
      where user_id = p_user_id and session_id = p_session_id;
      return jsonb_build_object('allowed', false, 'code', 'SESSION_EXPIRED');
    end if;

    update public.account_devices
      set device_id = p_device_id, last_seen_at = now(), expires_at = now() + interval '30 days'
      where user_id = p_user_id and session_id = p_session_id
      returning expires_at into expiry;
    return jsonb_build_object('allowed', true, 'expiresAt', expiry);
  end if;

  if p_action = 'touch' then
    return jsonb_build_object('allowed', false, 'code', 'SESSION_EXPIRED');
  end if;

  insert into public.revoked_account_sessions (user_id, session_id)
    select d.user_id, d.session_id
    from public.account_devices d
    where d.user_id = p_user_id and d.expires_at <= now()
    on conflict (user_id, session_id) do nothing;
  delete from public.account_devices
  where user_id = p_user_id and expires_at <= now();

  select d.device_id
    into active_device_id
    from public.account_devices d
    where d.user_id = p_user_id and d.device_id = p_device_id
    limit 1
    for update;

  if found then
    insert into public.revoked_account_sessions (user_id, session_id)
      select d.user_id, d.session_id
      from public.account_devices d
      where d.user_id = p_user_id and d.device_id = p_device_id
      on conflict (user_id, session_id) do nothing;
    delete from public.account_devices
    where user_id = p_user_id and device_id = p_device_id;
  else
    select count(*) into active_count
      from public.account_devices d
      where d.user_id = p_user_id and d.expires_at > now();
    if active_count >= 2 then
      return jsonb_build_object('allowed', false, 'code', 'DEVICE_LIMIT');
    end if;
  end if;

  insert into public.account_devices (user_id, session_id, device_id, last_seen_at, expires_at)
    values (p_user_id, p_session_id, p_device_id, now(), now() + interval '30 days')
    returning expires_at into expiry;
  return jsonb_build_object('allowed', true, 'expiresAt', expiry);
end;
$$;

revoke all on function public.manage_account_device(uuid, uuid, text, text) from public, anon, authenticated;
grant execute on function public.manage_account_device(uuid, uuid, text, text) to service_role;
