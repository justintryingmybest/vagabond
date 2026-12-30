-- TripFork schema for the friends beta.
--
-- Each trip is split in two JSON documents, shaped after `Trip` in
-- src/lib/types.ts:
-- - `trips.doc`: the plan (days, stops, places, times, booking links). This is
--   what people outside the trip see once it's published. A trigger strips
--   anything private from it on every write, whatever the app sends.
-- - `trip_private.doc`: the group's own details (booking confirmation codes,
--   prices, who booked and paid, expenses, votes, who skips which stop). Only
--   members of the trip can read it.
-- The fields that decide who can see or change a trip (author, visibility,
-- members) are real columns so row-level security can use them. Every save
-- bumps `version`; the app only writes when the version it read is still
-- current, and otherwise re-reads and re-applies the change, so two friends
-- editing at once don't overwrite each other.
--
-- To apply: paste this file into the Supabase dashboard's SQL Editor and run
-- it once (or `supabase db push` with the Supabase CLI).

create type member_role as enum ('owner', 'editor', 'viewer');
create type trip_visibility as enum ('private', 'members', 'public');

-- Profiles -------------------------------------------------------------------

create table profiles (
  id uuid primary key references auth.users on delete cascade,
  handle text unique not null check (handle ~ '^[a-z0-9_]{2,30}$'),
  name text not null check (char_length(name) between 1 and 60),
  -- { interests: string[], lodging: string, loyalty: string[] }
  prefs jsonb not null default '{}',
  created_at timestamptz not null default now()
);

-- Create a profile for every new account, from the name and handle the app
-- passes at sign-up. A taken handle gets a short random suffix.
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base text := lower(regexp_replace(coalesce(new.raw_user_meta_data->>'handle', split_part(new.email, '@', 1)), '[^a-zA-Z0-9_]', '', 'g'));
  h text;
begin
  base := left(case when char_length(base) < 2 then 'traveler' else base end, 24);
  h := base;
  while exists (select 1 from profiles where handle = h) loop
    h := base || '_' || substr(md5(random()::text), 1, 4);
  end loop;
  insert into profiles (id, handle, name)
  values (new.id, h, coalesce(nullif(trim(new.raw_user_meta_data->>'name'), ''), h));
  return new;
end $$;

create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();

alter table profiles enable row level security;
-- Beta: any signed-in traveler can see names and handles (needed to show
-- co-travelers and the leaderboard).
create policy "signed-in users read profiles" on profiles for select to authenticated using (true);
create policy "users edit own profile" on profiles for update to authenticated
  using (id = auth.uid()) with check (id = auth.uid());

-- Trips ----------------------------------------------------------------------

create table trips (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null default auth.uid() references profiles on delete cascade,
  visibility trip_visibility not null default 'private',
  published_at timestamptz,
  -- The trip this was copied from. Text, because the app's built-in example
  -- trips have ids like 't-lisbon' that aren't rows here.
  forked_from_id text,
  doc jsonb not null,
  version int not null default 1,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on trips (forked_from_id);

-- The members-only half of each trip:
-- { votes: Vote[], expenses: Expense[],
--   stops: { [stopId]: { skippedBy: string[], booking: Booking } } }
create table trip_private (
  trip_id uuid primary key references trips on delete cascade,
  doc jsonb not null default '{}',
  updated_at timestamptz not null default now()
);

-- The shareable plan: drops votes and expenses, and keeps only a stop
-- booking's status, provider and link.
create or replace function public_trip_doc(d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select (d - 'votes' - 'expenses' - 'members') || jsonb_build_object(
    'votes', '[]'::jsonb,
    'expenses', '[]'::jsonb,
    'days', coalesce((
      select jsonb_agg(
        (day - 'stops') || jsonb_build_object('stops', coalesce((
          select jsonb_agg(
            (s - 'skippedBy' - 'booking') || jsonb_build_object(
              'skippedBy', '[]'::jsonb,
              'booking', jsonb_strip_nulls(jsonb_build_object(
                'status', coalesce(s->'booking'->'status', '"not_needed"'::jsonb),
                'provider', s->'booking'->'provider',
                'url', s->'booking'->'url')))
            order by si)
          from jsonb_array_elements(case when jsonb_typeof(day->'stops') = 'array' then day->'stops' else '[]'::jsonb end)
            with ordinality as x(s, si)), '[]'::jsonb))
        order by di)
      from jsonb_array_elements(case when jsonb_typeof(d->'days') = 'array' then d->'days' else '[]'::jsonb end)
        with ordinality as y(day, di)), '[]'::jsonb))
$$;

create or replace function strip_private_from_trip() returns trigger
language plpgsql set search_path = public as $$
begin
  new.doc := public_trip_doc(new.doc);
  return new;
end $$;

create trigger trip_strip_private before insert or update of doc on trips
  for each row execute function strip_private_from_trip();
create index on trips (visibility, published_at desc);

create table trip_members (
  trip_id uuid references trips on delete cascade,
  user_id uuid references profiles on delete cascade,
  role member_role not null default 'editor',
  joined_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);
create index on trip_members (user_id);

-- Invite codes live apart from trips so that publishing a trip doesn't
-- reveal the code that lets people join it.
create table trip_invites (
  trip_id uuid primary key references trips on delete cascade,
  code text unique not null default substr(replace(gen_random_uuid()::text, '-', ''), 1, 12)
);

create or replace function is_trip_member(t uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (select 1 from trip_members where trip_id = t and user_id = auth.uid())
$$;

create or replace function can_edit_trip(t uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select exists (
    select 1 from trip_members
    where trip_id = t and user_id = auth.uid() and role in ('owner', 'editor')
  )
$$;

-- New trips: the author becomes the owner and the trip gets an invite code.
create or replace function on_trip_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into trip_members (trip_id, user_id, role) values (new.id, new.author_id, 'owner');
  insert into trip_invites (trip_id) values (new.id);
  insert into trip_private (trip_id) values (new.id);
  return new;
end $$;

create trigger trip_created after insert on trips
  for each row execute function on_trip_created();

-- Editors can change the plan; only the author can change who sees it.
create or replace function guard_trip_update() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.author_id <> old.author_id or new.created_at <> old.created_at
     or new.forked_from_id is distinct from old.forked_from_id then
    raise exception 'author, created_at and forked_from_id cannot change';
  end if;
  if (new.visibility <> old.visibility or new.published_at is distinct from old.published_at)
     and old.author_id <> auth.uid() then
    raise exception 'only the trip author can publish or change visibility';
  end if;
  new.updated_at := now();
  return new;
end $$;

create trigger trip_guard before update on trips
  for each row execute function guard_trip_update();

alter table trips enable row level security;
create policy "read own or public trips" on trips for select
  using (visibility = 'public' or is_trip_member(id));
create policy "authors create trips" on trips for insert to authenticated
  with check (author_id = auth.uid());
create policy "editors update trips" on trips for update to authenticated
  using (can_edit_trip(id)) with check (can_edit_trip(id));
create policy "authors delete trips" on trips for delete to authenticated
  using (author_id = auth.uid());

alter table trip_members enable row level security;
create policy "members see each other" on trip_members for select to authenticated
  using (is_trip_member(trip_id));
-- Leave a trip yourself, or remove someone from a trip you own.
create policy "leave or remove" on trip_members for delete to authenticated
  using (
    (user_id = auth.uid() and role <> 'owner')
    or exists (select 1 from trips where id = trip_id and author_id = auth.uid())
  );
create policy "owners change roles" on trip_members for update to authenticated
  using (exists (select 1 from trips where id = trip_id and author_id = auth.uid()));
-- New members are added only by the triggers and join_trip() below.

alter table trip_private enable row level security;
create policy "members read private details" on trip_private for select to authenticated
  using (is_trip_member(trip_id));
create policy "editors write private details" on trip_private for update to authenticated
  using (can_edit_trip(trip_id)) with check (can_edit_trip(trip_id));
-- No policy for anon: signed-out visitors get no rows (an embedded
-- trip_private comes back empty rather than as an error).

alter table trip_invites enable row level security;
create policy "members see invite code" on trip_invites for select to authenticated
  using (is_trip_member(trip_id));

-- Join a trip from an invite link. Returns the trip id.
create or replace function join_trip(invite text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  select trip_id into t from trip_invites where code = invite;
  if t is null then raise exception 'invite link not found'; end if;
  insert into trip_members (trip_id, user_id, role) values (t, auth.uid(), 'editor')
    on conflict do nothing;
  return t;
end $$;

-- Save both halves of a trip at once. Returns the new version, or null when
-- someone else saved first (the app then re-reads and retries).
create or replace function save_trip(
  p_id uuid,
  p_version int,
  p_doc jsonb,
  p_private jsonb,
  p_set_visibility boolean default false,
  p_visibility trip_visibility default null,
  p_published_at timestamptz default null
) returns int
language plpgsql security invoker set search_path = public as $$
declare v int;
begin
  if not can_edit_trip(p_id) then raise exception 'you can''t edit this trip'; end if;
  update trips set
    doc = p_doc,
    version = version + 1,
    visibility = case when p_set_visibility then p_visibility else visibility end,
    published_at = case when p_set_visibility then p_published_at else published_at end
  where id = p_id and version = p_version
  returning version into v;
  if v is null then return null; end if;
  update trip_private set doc = p_private, updated_at = now() where trip_id = p_id;
  return v;
end $$;

revoke execute on function save_trip(uuid, int, jsonb, jsonb, boolean, trip_visibility, timestamptz) from public, anon;
grant execute on function save_trip(uuid, int, jsonb, jsonb, boolean, trip_visibility, timestamptz) to authenticated;

-- Fork counts for Discover, including forks other people keep private.
create or replace function fork_stats()
returns table (trip_id text, total int, recent int)
language sql security definer stable set search_path = public as $$
  select forked_from_id, count(*)::int,
         count(*) filter (where created_at > now() - interval '7 days')::int
  from trips where forked_from_id is not null group by forked_from_id
$$;

revoke execute on function join_trip(text) from public, anon;
grant execute on function join_trip(text) to authenticated;
grant execute on function fork_stats() to anon, authenticated;

-- Live updates while friends plan together.
alter publication supabase_realtime add table trips, trip_members, trip_private;
