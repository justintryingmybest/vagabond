-- Traveler profiles, follows and "Want to go" saves.
--
-- What other people can see of you:
-- - Your public profile (tripfork.app/u/<handle>) shows your name, username,
--   the short bio you wrote (optional), your published trips, and how many
--   people follow you. Never your email, preferences, private or members-only
--   trips, or who you follow and who follows you.
-- - A profile can be looked up only one at a time, by username, and only if
--   the person has at least one published trip (or you share a trip with
--   them, or it's you), the same rule as before for seeing names.
--
-- What only you can see:
-- - Who you follow, and the trips you saved for later.
--
-- Abuse limits: 200 follows and 200 saves a day per person, at most 2,000
-- people followed and 1,000 trips saved in all. You can follow only someone
-- whose profile you can see, and save only a trip that's public (or one of
-- the app's built-in examples, 't-...').
--
-- Deleting your account removes your follows, the follows of you, and your
-- saves. Deleting a trip removes everyone's saves of it.
--
-- Safe to apply before or after the app update: older apps don't call any of
-- this, and the new app keeps follows and saves on the device until it's in.

-- Bio --------------------------------------------------------------------------

alter table profiles add column if not exists bio text not null default ''
  check (char_length(bio) <= 160);

-- One line of plain text, whatever the app sent.
create or replace function clean_profile() returns trigger
language plpgsql set search_path = public as $$
begin
  new.bio := btrim(left(btrim(regexp_replace(
    regexp_replace(coalesce(new.bio, ''), '[\x01-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', ' ', 'g'),
    '\s+', ' ', 'g')), 160));
  return new;
end $$;

drop trigger if exists profile_clean on profiles;
create trigger profile_clean before insert or update of bio on profiles
  for each row execute function clean_profile();
revoke execute on function clean_profile() from public, anon, authenticated;

-- The bio is meant to be public, so whoever can see your name can see it.
grant select (bio) on profiles to authenticated;
grant update (bio) on profiles to authenticated;

-- Follows ----------------------------------------------------------------------

-- `followee` is text: an account's id, or one of the app's built-in example
-- travelers ('u-justin'), who aren't accounts.
create table follows (
  follower_id uuid not null default auth.uid() references profiles on delete cascade,
  followee text not null check (
    followee ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or followee ~ '^u-[a-z0-9-]{1,30}$'),
  created_at timestamptz not null default now(),
  primary key (follower_id, followee),
  check (followee <> follower_id::text)
);
create index on follows (followee);
create index on follows (follower_id, created_at);

alter table follows enable row level security;
create policy "see who you follow" on follows for select to authenticated
  using (follower_id = (select auth.uid()));
create policy "unfollow" on follows for delete to authenticated
  using (follower_id = (select auth.uid()));
-- New follows only through follow_traveler(), which checks the limits.
revoke all on follows from anon, authenticated;
grant select, delete on follows to authenticated;
grant all on follows to service_role;

create or replace function follow_traveler(who text) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if who is null or char_length(who) > 40 then raise exception 'that traveler can''t be followed'; end if;
  if who ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if who::uuid = me then raise exception 'you can''t follow yourself'; end if;
    if not exists (select 1 from profiles where id = who::uuid) or not private.can_see_profile(who::uuid) then
      raise exception 'that traveler can''t be followed';
    end if;
  elsif who !~ '^u-[a-z0-9-]{1,30}$' then
    raise exception 'that traveler can''t be followed';
  end if;
  if exists (select 1 from follows where follower_id = me and followee = who) then return; end if;
  if (select count(*) from follows where follower_id = me and created_at > now() - interval '1 day') >= 200 then
    raise exception 'too many follows today, try again tomorrow';
  end if;
  if (select count(*) from follows where follower_id = me) >= 2000 then
    raise exception 'you follow the most travelers allowed; unfollow some first';
  end if;
  insert into follows (follower_id, followee) values (me, who) on conflict do nothing;
end $$;

-- Saved trips ("Want to go") ---------------------------------------------------

-- `trip_id` is text so the built-in examples ('t-croatia') can be saved too.
create table saved_trips (
  user_id uuid not null default auth.uid() references profiles on delete cascade,
  trip_id text not null check (
    trip_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or trip_id ~ '^t-[a-z0-9-]{1,40}$'),
  created_at timestamptz not null default now(),
  primary key (user_id, trip_id)
);
create index on saved_trips (trip_id);
create index on saved_trips (user_id, created_at);

alter table saved_trips enable row level security;
create policy "see your saves" on saved_trips for select to authenticated
  using (user_id = (select auth.uid()));
create policy "unsave" on saved_trips for delete to authenticated
  using (user_id = (select auth.uid()));
revoke all on saved_trips from anon, authenticated;
grant select, delete on saved_trips to authenticated;
grant all on saved_trips to service_role;

create or replace function save_for_later(t text) returns void
language plpgsql security definer set search_path = public, private as $$
declare me uuid := auth.uid();
begin
  if me is null then raise exception 'sign in first'; end if;
  if t is null or char_length(t) > 40 then raise exception 'that trip can''t be saved'; end if;
  if t ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
    if not exists (select 1 from trips where id = t::uuid
                   and ((visibility = 'public' and hidden_at is null) or private.is_trip_member(id))) then
      raise exception 'that trip can''t be saved';
    end if;
  elsif t !~ '^t-[a-z0-9-]{1,40}$' then
    raise exception 'that trip can''t be saved';
  end if;
  if exists (select 1 from saved_trips where user_id = me and trip_id = t) then return; end if;
  if (select count(*) from saved_trips where user_id = me and created_at > now() - interval '1 day') >= 200 then
    raise exception 'too many saves today, try again tomorrow';
  end if;
  if (select count(*) from saved_trips where user_id = me) >= 1000 then
    raise exception 'you''ve saved the most trips allowed; remove some first';
  end if;
  insert into saved_trips (user_id, trip_id) values (me, t) on conflict do nothing;
end $$;

-- Your saved trips that are still public (or that you're on), newest saves
-- first, as rows the app can show.
create or replace function my_saved_trips() returns jsonb
language sql security definer stable set search_path = public, private as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'trip', jsonb_build_object(
        'id', t.id, 'author_id', t.author_id, 'visibility', t.visibility,
        'published_at', t.published_at, 'slug', t.slug,
        'forked_from_id', t.forked_from_id, 'doc', t.doc, 'version', t.version),
      'author', jsonb_build_object('name', p.name, 'handle', p.handle))
    order by s.created_at desc), '[]'::jsonb)
  from (select * from saved_trips where user_id = auth.uid()
        and trip_id ~ '^[0-9a-f]{8}-' order by created_at desc limit 100) s
  join trips t on t.id = s.trip_id::uuid
  join profiles p on p.id = t.author_id
  where (t.visibility = 'public' and t.hidden_at is null) or private.is_trip_member(t.id)
$$;

-- Cleanup ------------------------------------------------------------------------

-- Text ids have no foreign key, so remove them by hand when what they point at goes.
create or replace function forget_deleted_trip() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from saved_trips where trip_id = old.id::text;
  return old;
end $$;
create trigger trip_forget_saves after delete on trips
  for each row execute function forget_deleted_trip();

create or replace function forget_deleted_profile() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from follows where followee = old.id::text;
  return old;
end $$;
create trigger profile_forget_follows after delete on profiles
  for each row execute function forget_deleted_profile();

revoke execute on function forget_deleted_trip() from public, anon, authenticated;
revoke execute on function forget_deleted_profile() from public, anon, authenticated;

-- Public profiles ------------------------------------------------------------------

-- One traveler by username: name, bio, published trips (newest first, at most
-- 24) and follower count. Works signed out. Null when the profile isn't
-- visible, so a made-up username and a private one look the same.
create or replace function public_profile(who text) returns jsonb
language plpgsql security definer stable set search_path = public, private as $$
declare p profiles;
begin
  if who is null or who !~ '^[a-z0-9_]{2,30}$' then return null; end if;
  select * into p from profiles where handle = who;
  if p.id is null then return null; end if;
  if not (exists (select 1 from trips where author_id = p.id and visibility = 'public' and hidden_at is null)
          or (auth.uid() is not null and private.can_see_profile(p.id))) then
    return null;
  end if;
  return jsonb_build_object(
    'id', p.id, 'name', p.name, 'handle', p.handle, 'bio', p.bio,
    'followers', (select count(*) from follows where followee = p.id::text),
    'trips', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', t.id, 'author_id', t.author_id, 'visibility', t.visibility,
          'published_at', t.published_at, 'slug', t.slug,
          'forked_from_id', t.forked_from_id, 'doc', t.doc, 'version', t.version)
        order by t.published_at desc nulls last)
      from (select * from trips where author_id = p.id and visibility = 'public' and hidden_at is null
            order by published_at desc nulls last limit 24) t), '[]'::jsonb),
    'forks', (select count(distinct f.author_id) from trips f
              join trips s on f.forked_from_id = s.id::text
              where s.author_id = p.id and s.visibility = 'public' and s.hidden_at is null));
end $$;

-- New trips from the people you follow, newest first (at most 30).
create or replace function following_feed() returns jsonb
language sql security definer stable set search_path = public as $$
  select coalesce(jsonb_agg(jsonb_build_object(
      'trip', jsonb_build_object(
        'id', t.id, 'author_id', t.author_id, 'visibility', t.visibility,
        'published_at', t.published_at, 'slug', t.slug,
        'forked_from_id', t.forked_from_id, 'doc', t.doc, 'version', t.version),
      'author', jsonb_build_object('name', p.name, 'handle', p.handle))
    order by t.published_at desc), '[]'::jsonb)
  from (select tr.* from trips tr
        join follows f on f.followee = tr.author_id::text and f.follower_id = auth.uid()
        where tr.visibility = 'public' and tr.hidden_at is null and tr.published_at is not null
        order by tr.published_at desc limit 30) t
  join profiles p on p.id = t.author_id
$$;

-- API access ---------------------------------------------------------------------------

revoke execute on function follow_traveler(text) from public, anon;
grant execute on function follow_traveler(text) to authenticated, service_role;
revoke execute on function save_for_later(text) from public, anon;
grant execute on function save_for_later(text) to authenticated, service_role;
revoke execute on function my_saved_trips() from public, anon;
grant execute on function my_saved_trips() to authenticated, service_role;
revoke execute on function following_feed() from public, anon;
grant execute on function following_feed() to authenticated, service_role;
revoke execute on function public_profile(text) from public;
grant execute on function public_profile(text) to anon, authenticated, service_role;
