-- Keep the access-check helpers out of the public API. Row-level security
-- policies still use them, but nobody can call them as /rest/v1/rpc/...
-- (Supabase's security advisor flags security-definer functions in the
-- exposed `public` schema). Policies keep working because they refer to the
-- functions themselves, not their names.
create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to anon, authenticated, service_role;

alter function public.is_trip_member(uuid) set schema private;
alter function public.can_edit_trip(uuid) set schema private;
alter function public.can_see_profile(uuid) set schema private;

-- Functions that call the helpers by name need to find them.
alter function public.save_trip(uuid, int, jsonb, jsonb, boolean, trip_visibility, timestamptz, text)
  set search_path = public, private;
alter function public.trip_invite_code(uuid) set search_path = public, private;
