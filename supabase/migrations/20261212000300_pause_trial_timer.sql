alter table public.relationships
  add column if not exists trial_seconds_used integer not null default 0
    check (trial_seconds_used between 0 and 600),
  add column if not exists trial_active_since timestamptz;

update public.relationships
set trial_active_since = started_at
where status = 'trial'
  and trial_active_since is null
  and trial_seconds_used = 0;

create or replace function public.pause_trial(_relationship_id uuid)
returns integer
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  relationship public.relationships%rowtype;
  updated_seconds integer;
begin
  if owner_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select * into relationship
    from public.relationships
    where id = _relationship_id and user_id = owner_id
    for update;
  if not found then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;
  if relationship.status <> 'trial' then
    raise exception 'invalid_relationship_status' using errcode = '23514';
  end if;

  updated_seconds := relationship.trial_seconds_used;
  if relationship.trial_active_since is not null then
    updated_seconds := least(
      600,
      relationship.trial_seconds_used +
        greatest(0, floor(extract(epoch from (now() - relationship.trial_active_since)))::integer)
    );
    update public.relationships
      set trial_seconds_used = updated_seconds,
          trial_active_since = null
      where id = _relationship_id and user_id = owner_id;
  end if;

  return updated_seconds;
end;
$$;

create or replace function public.resume_trial(_relationship_id uuid)
returns timestamptz
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  relationship public.relationships%rowtype;
  resumed_at timestamptz;
begin
  if owner_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  select * into relationship
    from public.relationships
    where id = _relationship_id and user_id = owner_id
    for update;
  if not found then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;
  if relationship.status <> 'trial' then
    raise exception 'invalid_relationship_status' using errcode = '23514';
  end if;
  if relationship.trial_seconds_used >= 600 then
    raise exception 'trial_expired' using errcode = '23514';
  end if;

  if relationship.trial_active_since is null then
    update public.relationships
      set trial_active_since = now()
      where id = _relationship_id and user_id = owner_id
      returning trial_active_since into resumed_at;
  else
    resumed_at := relationship.trial_active_since;
  end if;

  return resumed_at;
end;
$$;

revoke all on function public.pause_trial(uuid) from public, anon;
revoke all on function public.resume_trial(uuid) from public, anon;
grant execute on function public.pause_trial(uuid) to authenticated;
grant execute on function public.resume_trial(uuid) to authenticated;
