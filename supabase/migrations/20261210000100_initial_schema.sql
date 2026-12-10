create extension if not exists pgcrypto with schema extensions;

create table public.characters (
  id text primary key,
  gender text not null check (gender in ('female', 'male')),
  age_group text not null check (age_group in ('teen', 'twenties', 'forties')),
  sort_order smallint not null,
  name text not null,
  english_name text not null default '',
  personality text not null default '',
  english_personality text not null default '',
  bio text not null default '',
  english_bio text not null default '',
  tone_guide text not null default '',
  photo_url text,
  voice_id text not null default 'warm-female',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (gender, age_group, sort_order)
);

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  nickname text not null default '' check (char_length(nickname) <= 30),
  auto_voice boolean not null default false,
  consent_adult boolean not null default false,
  consent_ai_companion boolean not null default false,
  consent_data_processing boolean not null default false,
  consent_medical_limit boolean not null default false,
  consented_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint all_consents_required check (
    consented_at is null or (
      consent_adult and consent_ai_companion and
      consent_data_processing and consent_medical_limit
    )
  )
);

create table public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('user', 'admin')),
  created_at timestamptz not null default now()
);

create table public.admin_allowlist (
  email text primary key,
  enabled boolean not null default true,
  created_at timestamptz not null default now()
);

insert into public.admin_allowlist (email)
values ('replace-this-with-your-admin-email@example.invalid')
on conflict (email) do update set enabled = excluded.enabled;

create table public.guest_rate_limits (
  guest_id text primary key check (char_length(guest_id) between 8 and 100),
  window_started_at timestamptz not null default now(),
  request_count integer not null default 0 check (request_count >= 0)
);

create table public.relationships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  character_id text not null references public.characters(id) on delete restrict,
  status text not null check (status in ('trial', 'confirmed')),
  started_at timestamptz not null default now(),
  last_message text not null default '',
  memory_note text not null default '' check (char_length(memory_note) <= 3500),
  user_message_count integer not null default 0 check (user_message_count >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index relationships_one_active_character
  on public.relationships (user_id, character_id);
create index relationships_user_updated
  on public.relationships (user_id, updated_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  relationship_id uuid not null references public.relationships(id) on delete cascade,
  role text not null check (role in ('user', 'assistant')),
  content text not null check (char_length(content) between 1 and 1000),
  is_crisis boolean not null default false,
  created_at timestamptz not null default now()
);
create index messages_relationship_created
  on public.messages (relationship_id, created_at desc);

create table public.past_friends (
  user_id uuid not null references auth.users(id) on delete cascade,
  character_id text not null references public.characters(id) on delete cascade,
  left_at timestamptz not null default now(),
  primary key (user_id, character_id)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references auth.users(id) on delete set null,
  reporter_email text,
  reporter_guest_id text,
  character_id text not null references public.characters(id) on delete restrict,
  message_content text not null check (char_length(message_content) <= 1000),
  reason text not null check (reason in ('inappropriate', 'unsafe', 'factual', 'other')),
  created_at timestamptz not null default now(),
  constraint report_actor_required check (
    reporter_id is not null or reporter_guest_id is not null
  )
);
create index reports_created_at on public.reports (created_at desc);

create or replace function public.has_role(_user_id uuid, _role text)
returns boolean
language sql
stable
security definer
set search_path = public, pg_temp
as $$
  select exists (
    select 1
    from public.user_roles
    where user_id = _user_id and role = _role
  );
$$;

revoke all on function public.has_role(uuid, text) from public;
grant execute on function public.has_role(uuid, text) to authenticated;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  assigned_role text := 'user';
begin
  insert into public.profiles (
    id,
    consent_adult,
    consent_ai_companion,
    consent_data_processing,
    consent_medical_limit,
    consented_at
  )
  values (
    new.id,
    coalesce((new.raw_user_meta_data ->> 'consent_adult')::boolean, false),
    coalesce((new.raw_user_meta_data ->> 'consent_ai_companion')::boolean, false),
    coalesce((new.raw_user_meta_data ->> 'consent_data_processing')::boolean, false),
    coalesce((new.raw_user_meta_data ->> 'consent_medical_limit')::boolean, false),
    case
      when coalesce((new.raw_user_meta_data ->> 'consent_adult')::boolean, false)
       and coalesce((new.raw_user_meta_data ->> 'consent_ai_companion')::boolean, false)
       and coalesce((new.raw_user_meta_data ->> 'consent_data_processing')::boolean, false)
       and coalesce((new.raw_user_meta_data ->> 'consent_medical_limit')::boolean, false)
      then now()
      else null
    end
  )
  on conflict (id) do nothing;

  if exists (
    select 1 from public.admin_allowlist
    where email = lower(trim(new.email)) and enabled
  ) then
    assigned_role := 'admin';
  end if;

  insert into public.user_roles (user_id, role)
  values (new.id, assigned_role)
  on conflict (user_id) do update set role = excluded.role;

  return new;
end;
$$;

create or replace function public.consume_guest_quota(_guest_id text, _limit integer default 60)
returns boolean
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  allowed boolean := false;
begin
  if _guest_id is null or char_length(_guest_id) < 8 or _limit < 1 then
    return false;
  end if;

  insert into public.guest_rate_limits (guest_id, window_started_at, request_count)
  values (_guest_id, now(), 1)
  on conflict (guest_id) do update
  set
    window_started_at = case
      when public.guest_rate_limits.window_started_at < now() - interval '1 hour' then now()
      else public.guest_rate_limits.window_started_at
    end,
    request_count = case
      when public.guest_rate_limits.window_started_at < now() - interval '1 hour' then 1
      else public.guest_rate_limits.request_count + 1
    end
  returning request_count <= _limit into allowed;

  return allowed;
end;
$$;
revoke all on function public.consume_guest_quota(text, integer) from public, anon, authenticated;
grant execute on function public.consume_guest_quota(text, integer) to service_role;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create or replace function public.enforce_active_friend_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  active_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if not public.has_role(new.user_id, 'admin') then
    select count(*) into active_count
      from public.relationships
      where user_id = new.user_id
        and status in ('trial', 'confirmed')
        and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);
    if active_count >= 2 then
      raise exception 'friend_limit_reached' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create trigger relationship_friend_limit
  before insert or update of status on public.relationships
  for each row execute procedure public.enforce_active_friend_limit();

create or replace function public.end_relationship(_relationship_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owned_character_id text;
begin
  select character_id into owned_character_id
    from public.relationships
    where id = _relationship_id and user_id = auth.uid()
    for update;
  if owned_character_id is null then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;

  insert into public.past_friends (user_id, character_id, left_at)
  values (auth.uid(), owned_character_id, now())
  on conflict (user_id, character_id) do update set left_at = excluded.left_at;

  delete from public.relationships
    where id = _relationship_id and user_id = auth.uid();
end;
$$;
revoke all on function public.end_relationship(uuid) from public, anon;
grant execute on function public.end_relationship(uuid) to authenticated;

create or replace function public.end_relationship_for_user(
  _user_id uuid,
  _relationship_id uuid
)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owned_character_id text;
begin
  select character_id into owned_character_id
    from public.relationships
    where id = _relationship_id and user_id = _user_id
    for update;
  if owned_character_id is null then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;

  insert into public.past_friends (user_id, character_id, left_at)
  values (_user_id, owned_character_id, now())
  on conflict (user_id, character_id) do update set left_at = excluded.left_at;

  delete from public.relationships
    where id = _relationship_id and user_id = _user_id;
end;
$$;
revoke all on function public.end_relationship_for_user(uuid, uuid) from public, anon, authenticated;
grant execute on function public.end_relationship_for_user(uuid, uuid) to service_role;

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_touch_updated_at
  before update on public.profiles
  for each row execute procedure public.touch_updated_at();
create trigger characters_touch_updated_at
  before update on public.characters
  for each row execute procedure public.touch_updated_at();
create trigger relationships_touch_updated_at
  before update on public.relationships
  for each row execute procedure public.touch_updated_at();

alter table public.characters enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.admin_allowlist enable row level security;
alter table public.guest_rate_limits enable row level security;
alter table public.relationships enable row level security;
alter table public.messages enable row level security;
alter table public.past_friends enable row level security;
alter table public.reports enable row level security;

create policy "characters are readable"
  on public.characters for select
  using (true);
create policy "admins manage characters"
  on public.characters for all to authenticated
  using (public.has_role(auth.uid(), 'admin'))
  with check (public.has_role(auth.uid(), 'admin'));

create policy "users read own profile"
  on public.profiles for select to authenticated
  using (id = auth.uid());
create policy "users update own profile"
  on public.profiles for update to authenticated
  using (id = auth.uid())
  with check (id = auth.uid());

create policy "users read own role"
  on public.user_roles for select to authenticated
  using (user_id = auth.uid());

create policy "users manage own relationships"
  on public.relationships for select to authenticated
  using (user_id = auth.uid());
create policy "users create own relationships"
  on public.relationships for insert to authenticated
  with check (user_id = auth.uid());
create policy "users update own relationships"
  on public.relationships for update to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());
create policy "users delete own relationships"
  on public.relationships for delete to authenticated
  using (user_id = auth.uid());

create policy "users read own messages"
  on public.messages for select to authenticated
  using (
    exists (
      select 1 from public.relationships r
      where r.id = relationship_id and r.user_id = auth.uid()
    )
  );
create policy "users create own messages"
  on public.messages for insert to authenticated
  with check (
    role = 'user' and exists (
      select 1 from public.relationships r
      where r.id = relationship_id and r.user_id = auth.uid()
    )
  );

create policy "users manage own past friends"
  on public.past_friends for all to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

create policy "admins read reports"
  on public.reports for select to authenticated
  using (public.has_role(auth.uid(), 'admin'));

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'character-photos',
  'character-photos',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
)
on conflict (id) do update
set public = false,
    file_size_limit = 5242880,
    allowed_mime_types = excluded.allowed_mime_types;

create policy "admins upload character photos"
  on storage.objects for insert to authenticated
  with check (
    bucket_id = 'character-photos'
    and public.has_role(auth.uid(), 'admin')
  );
create policy "admins update character photos"
  on storage.objects for update to authenticated
  using (
    bucket_id = 'character-photos'
    and public.has_role(auth.uid(), 'admin')
  )
  with check (
    bucket_id = 'character-photos'
    and public.has_role(auth.uid(), 'admin')
  );
create policy "character photos are readable"
  on storage.objects for select
  using (
    bucket_id = 'character-photos'
    and public.has_role(auth.uid(), 'admin')
  );
