-- Patch: keep private trip details private.
--
-- Only for a Supabase project that already ran an earlier version of
-- supabase/migrations/0001_init.sql (one without the `trip_private` table).
-- A fresh project only needs 0001_init.sql. Safe to run more than once.
--
-- Paste into the SQL Editor and run. It moves booking confirmation codes,
-- prices, payers, expenses, votes and skips out of the shareable trip plan
-- into a members-only table.

-- The members-only half of each trip:
-- { votes: Vote[], expenses: Expense[],
--   stops: { [stopId]: { skippedBy: string[], booking: Booking } } }
create table if not exists trip_private (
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

-- Members-only details from an old-style trip document (used once, below).
create or replace function private_trip_doc(d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select jsonb_build_object(
    'votes', coalesce(d->'votes', '[]'::jsonb),
    'expenses', coalesce(d->'expenses', '[]'::jsonb),
    'stops', coalesce((
      select jsonb_object_agg(s->>'id', jsonb_build_object(
        'skippedBy', coalesce(s->'skippedBy', '[]'::jsonb),
        'booking', coalesce(s->'booking', '{}'::jsonb)))
      from jsonb_array_elements(coalesce(d->'days', '[]'::jsonb)) day,
           jsonb_array_elements(coalesce(day->'stops', '[]'::jsonb)) s
    ), '{}'::jsonb))
$$;

-- Move existing private details over before stripping them.
insert into trip_private (trip_id, doc)
select id, private_trip_doc(doc) from trips
on conflict (trip_id) do nothing;

drop trigger if exists trip_strip_private on trips;
create trigger trip_strip_private before insert or update of doc on trips
  for each row execute function strip_private_from_trip();

update trips set doc = doc;  -- runs the trigger, which strips private fields

-- New trips: the author becomes the owner and the trip gets an invite code.
create or replace function on_trip_created() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into trip_members (trip_id, user_id, role) values (new.id, new.author_id, 'owner');
  insert into trip_invites (trip_id) values (new.id);
  insert into trip_private (trip_id) values (new.id);
  return new;
end $$;

alter table trip_private enable row level security;
drop policy if exists "members read private details" on trip_private;
create policy "members read private details" on trip_private for select to authenticated
  using (is_trip_member(trip_id));
drop policy if exists "editors write private details" on trip_private;
create policy "editors write private details" on trip_private for update to authenticated
  using (can_edit_trip(trip_id)) with check (can_edit_trip(trip_id));
-- No policy for anon: signed-out visitors get no rows (an embedded
-- trip_private comes back empty rather than as an error).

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

do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'trip_private'
  ) then
    alter publication supabase_realtime add table trip_private;
  end if;
end $$;
