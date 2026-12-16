create or replace function public.enforce_active_friend_limit()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  friend_count integer;
begin
  perform pg_advisory_xact_lock(hashtext(new.user_id::text));
  if new.status = 'confirmed'
    and not public.has_role(new.user_id, 'admin')
  then
    select count(*) into friend_count
      from public.relationships
      where user_id = new.user_id
        and status = 'confirmed'
        and id <> coalesce(new.id, '00000000-0000-0000-0000-000000000000'::uuid);
    if friend_count >= 2 then
      raise exception 'friend_limit_reached' using errcode = '23514';
    end if;
  end if;
  return new;
end;
$$;

create or replace function public.confirm_friend(_relationship_id uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  owner_id uuid := auth.uid();
  relationship_status text;
  friend_count integer;
begin
  if owner_id is null then
    raise exception 'authentication_required' using errcode = '42501';
  end if;

  perform pg_advisory_xact_lock(hashtext(owner_id::text));

  select status into relationship_status
    from public.relationships
    where id = _relationship_id and user_id = owner_id
    for update;
  if relationship_status is null then
    raise exception 'relationship_not_found' using errcode = 'P0002';
  end if;
  if relationship_status = 'confirmed' then
    return;
  end if;
  if relationship_status <> 'trial' then
    raise exception 'invalid_relationship_status' using errcode = '23514';
  end if;

  if not public.has_role(owner_id, 'admin') then
    select count(*) into friend_count
      from public.relationships
      where user_id = owner_id and status = 'confirmed';
    if friend_count >= 2 then
      raise exception 'friend_limit_reached' using errcode = '23514';
    end if;
  end if;

  update public.relationships
    set status = 'confirmed'
    where id = _relationship_id and user_id = owner_id;
end;
$$;

revoke all on function public.confirm_friend(uuid) from public, anon;
grant execute on function public.confirm_friend(uuid) to authenticated;
