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

-- Names and handles of people who published a trip are public, like the trip.
create policy "anyone reads authors of public trips" on profiles for select to anon
  using (exists (select 1 from trips where trips.author_id = profiles.id and trips.visibility = 'public'));
-- Signed-out visitors see only the public parts of a profile, not preferences.
revoke select on profiles from anon;
grant select (id, handle, name) on profiles to anon;
