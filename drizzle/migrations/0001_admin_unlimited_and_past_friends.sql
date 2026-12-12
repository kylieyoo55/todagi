create or replace function public.enforce_friend_limit()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if public.has_role(new.user_id, 'admin'::public.app_role) then
    return new;
  end if;
  if (select count(*) from public.relationships where user_id = new.user_id) >= 2 then
    raise exception 'friend_limit_reached';
  end if;
  return new;
end $function$;

create table public.past_friends (
  user_id uuid not null,
  character_id uuid not null references public.characters(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, character_id)
);

grant select, insert, delete on public.past_friends to authenticated;
grant all on public.past_friends to service_role;

alter table public.past_friends enable row level security;

create policy "Own past friends select" on public.past_friends
  for select to authenticated using (user_id = auth.uid());
create policy "Own past friends insert" on public.past_friends
  for insert to authenticated with check (user_id = auth.uid());
create policy "Own past friends delete" on public.past_friends
  for delete to authenticated using (user_id = auth.uid());