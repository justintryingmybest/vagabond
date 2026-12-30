-- Protection against scraping, spam and bad links, for when trips start
-- being shared outside the friend group.
--
-- 1. Booking links must be https. Anything else (javascript:, data:, http:,
--    made-up schemes) is dropped from the public plan on every save. The app
--    also refuses to open such links.
-- 2. Signed-out visitors can't list trips or profiles any more. A public trip
--    page asks for one trip by its link with public_trip(), which returns the
--    trip, its author's name and handle, and its fork count.
-- 3. Anyone signed in can report a public trip. Once 3 different people have
--    reported it, it's hidden from everyone except its members until an admin
--    looks at it (see docs/supabase-setup.md, "Reported trips").
-- 4. Joining trips is capped at 30 a day per person.

-- 1. https-only booking links ------------------------------------------------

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
                'url', case
                  when jsonb_typeof(s->'booking'->'url') = 'string'
                   and (s->'booking'->>'url') ~* '^https://[a-z0-9.-]+(:[0-9]+)?([/?#][^[:space:]<>"]*)?$'
                   and char_length(s->'booking'->>'url') <= 2000
                  then s->'booking'->'url'
                end)))
            order by si)
          from jsonb_array_elements(case when jsonb_typeof(day->'stops') = 'array' then day->'stops' else '[]'::jsonb end)
            with ordinality as x(s, si)), '[]'::jsonb))
        order by di)
      from jsonb_array_elements(case when jsonb_typeof(d->'days') = 'array' then d->'days' else '[]'::jsonb end)
        with ordinality as y(day, di)), '[]'::jsonb))
$$;

-- Clean links already saved.
update trips set doc = doc;

-- 3 (columns first, since 2 uses them). Hidden trips -------------------------

alter table trips add column hidden_at timestamptz;

-- Nobody can hide or unhide a trip through the API; only report_trip() and
-- an admin in the dashboard can.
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
  if new.hidden_at is distinct from old.hidden_at and current_user in ('anon', 'authenticated') then
    raise exception 'hidden trips are reviewed by TripFork';
  end if;
  new.updated_at := now();
  return new;
end $$;

create or replace function check_new_trip() returns trigger
language plpgsql security invoker set search_path = public as $$
begin
  if (select count(*) from trips where author_id = new.author_id
      and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too many new trips today, try again tomorrow';
  end if;
  if new.forked_from_id is not null and new.forked_from_id !~ '^t-[a-z0-9-]{1,40}$' then
    if new.forked_from_id !~ '^[0-9a-f-]{36}$'
       or not exists (select 1 from trips where id = new.forked_from_id::uuid) then
      raise exception 'forked_from_id must be a trip you can see';
    end if;
  end if;
  if current_user in ('anon', 'authenticated') then
    new.hidden_at := null;
  end if;
  return new;
end $$;

alter policy "read own or public trips" on trips
  using ((visibility = 'public' and hidden_at is null) or private.is_trip_member(id));

create or replace function private.can_see_profile(p uuid) returns boolean
language sql security definer stable set search_path = public as $$
  select p = auth.uid()
    or exists (select 1 from trip_members a join trip_members b on a.trip_id = b.trip_id
               where a.user_id = auth.uid() and b.user_id = p)
    or exists (select 1 from trips where author_id = p and visibility = 'public' and hidden_at is null)
$$;

create or replace function fork_stats()
returns table (trip_id text, total int, recent int)
language sql security definer stable set search_path = public as $$
  select f.forked_from_id, count(distinct f.author_id)::int,
         count(distinct f.author_id) filter (where f.created_at > now() - interval '7 days')::int
  from trips f
  where f.forked_from_id is not null
    and (f.forked_from_id like 't-%'
         or exists (select 1 from trips s where s.id::text = f.forked_from_id
                    and s.visibility = 'public' and s.hidden_at is null))
  group by f.forked_from_id
$$;

create table trip_reports (
  trip_id uuid references trips on delete cascade,
  reporter_id uuid references profiles on delete cascade,
  reason text not null check (char_length(reason) <= 500),
  created_at timestamptz not null default now(),
  primary key (trip_id, reporter_id)
);
create index on trip_reports (reporter_id, created_at);
-- Only report_trip() and the dashboard touch reports.
alter table trip_reports enable row level security;
revoke all on trip_reports from anon, authenticated;
grant all on trip_reports to service_role;

create or replace function report_trip(t uuid, reason text default '') returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if not exists (select 1 from trips where id = t and visibility = 'public' and hidden_at is null) then
    raise exception 'that trip isn''t public';
  end if;
  if exists (select 1 from trips where id = t and author_id = auth.uid()) then
    raise exception 'you can''t report your own trip';
  end if;
  if (select count(*) from trip_reports where reporter_id = auth.uid()
      and created_at > now() - interval '1 day') >= 10 then
    raise exception 'too many reports today, try again tomorrow';
  end if;
  insert into trip_reports (trip_id, reporter_id, reason)
    values (t, auth.uid(), left(coalesce(reason, ''), 500))
    on conflict do nothing;
  if (select count(*) from trip_reports where trip_id = t) >= 3 then
    update trips set hidden_at = now() where id = t and hidden_at is null;
  end if;
end $$;

-- 2. One public trip at a time for signed-out visitors -------------------------

create or replace function public_trip(key text) returns jsonb
language sql security definer stable set search_path = public as $$
  select jsonb_build_object(
    'trip', jsonb_build_object(
      'id', t.id, 'author_id', t.author_id, 'visibility', t.visibility,
      'published_at', t.published_at, 'slug', t.slug,
      'forked_from_id', t.forked_from_id, 'doc', t.doc, 'version', t.version),
    'author', jsonb_build_object('name', p.name, 'handle', p.handle),
    'forks', (select count(distinct f.author_id) from trips f where f.forked_from_id = t.id::text))
  from trips t join profiles p on p.id = t.author_id
  where t.visibility = 'public' and t.hidden_at is null
    and char_length(key) <= 80
    and (t.slug = key or t.id::text = key)
  limit 1
$$;

revoke select on trips from anon;
revoke select on profiles from anon;
drop policy "anyone reads authors of public trips" on profiles;
revoke execute on function fork_stats() from anon;

-- 4. Joining is capped ----------------------------------------------------------

create or replace function join_trip(invite text) returns uuid
language plpgsql security definer set search_path = public as $$
declare t uuid;
begin
  if auth.uid() is null then raise exception 'sign in first'; end if;
  if (select count(*) from trip_members where user_id = auth.uid()
      and joined_at > now() - interval '1 day') >= 30 then
    raise exception 'too many trips joined today, try again tomorrow';
  end if;
  select trip_id into t from trip_invites
    where code = invite and created_at > now() - interval '14 days';
  if t is null then raise exception 'this invite link is invalid or has expired; ask for a new one'; end if;
  insert into trip_members (trip_id, user_id, role) values (t, auth.uid(), 'editor')
    on conflict do nothing;
  return t;
end $$;

-- API access for the new functions.
revoke execute on function report_trip(uuid, text) from public, anon;
grant execute on function report_trip(uuid, text) to authenticated, service_role;
revoke execute on function public_trip(text) from public;
grant execute on function public_trip(text) to anon, authenticated, service_role;
