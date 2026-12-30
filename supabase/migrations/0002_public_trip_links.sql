-- Public trip links (tripfork.app/t/<slug>) for recaps shared on Instagram,
-- TikTok and in chats. People who tap a link aren't signed in, so they need
-- to read the trip (already allowed by "read own or public trips") and the
-- author's name and handle.

alter table trips add column slug text unique
  check (slug ~ '^[a-z0-9-]{1,80}$');

-- Like visibility, only the author picks the link.
create or replace function guard_trip_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.author_id <> old.author_id or new.created_at <> old.created_at
     or new.forked_from_id is distinct from old.forked_from_id then
    raise exception 'author, created_at and forked_from_id cannot change';
  end if;
  if (new.visibility <> old.visibility or new.published_at is distinct from old.published_at
      or new.slug is distinct from old.slug)
     and old.author_id <> auth.uid() then
    raise exception 'only the trip author can publish or change visibility';
  end if;
  new.updated_at := now();
  return new;
end $$;

-- save_trip() also sets the link when a trip is published. Same as in 0001,
-- plus p_slug; the old signature is dropped so there's one version to call.
drop function save_trip(uuid, int, jsonb, jsonb, boolean, trip_visibility, timestamptz);
create function save_trip(
  p_id uuid,
  p_version int,
  p_doc jsonb,
  p_private jsonb,
  p_set_visibility boolean default false,
  p_visibility trip_visibility default null,
  p_published_at timestamptz default null,
  p_slug text default null
) returns int
language plpgsql security invoker set search_path = public as $$
declare v int;
begin
  if not can_edit_trip(p_id) then raise exception 'you can''t edit this trip'; end if;
  update trips set
    doc = p_doc,
    version = version + 1,
    visibility = case when p_set_visibility then p_visibility else visibility end,
    published_at = case when p_set_visibility then p_published_at else published_at end,
    slug = case when p_set_visibility and p_slug is not null then p_slug else slug end
  where id = p_id and version = p_version
  returning version into v;
  if v is null then return null; end if;
  update trip_private set doc = p_private, updated_at = now() where trip_id = p_id;
  return v;
end $$;

revoke execute on function save_trip(uuid, int, jsonb, jsonb, boolean, trip_visibility, timestamptz, text) from public, anon;
grant execute on function save_trip(uuid, int, jsonb, jsonb, boolean, trip_visibility, timestamptz, text) to authenticated;

-- Names and handles of people who published a trip are public, like the trip.
create policy "anyone reads authors of public trips" on profiles for select to anon
  using (exists (select 1 from trips where trips.author_id = profiles.id and trips.visibility = 'public'));
-- Signed-out visitors see only the public parts of a profile, not preferences.
revoke select on profiles from anon;
grant select (id, handle, name) on profiles to anon;
