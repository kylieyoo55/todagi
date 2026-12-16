-- Newer Supabase projects no longer grant API roles access to new tables
-- automatically. Every table below has row level security enabled, so these
-- grants only open the door; the RLS policies still decide which rows a user sees.

-- Server-side Edge Functions (service role) need full access.
grant usage on schema public to anon, authenticated, service_role;
grant all on all tables in schema public to service_role;
grant all on all sequences in schema public to service_role;

-- Signed-in users: access governed by the RLS policies in the initial schema.
grant select, insert, update, delete on
  public.characters,
  public.profiles,
  public.user_roles,
  public.relationships,
  public.messages,
  public.past_friends,
  public.reports
to authenticated;

-- Guests only read the public character list.
grant select on public.characters to anon;
