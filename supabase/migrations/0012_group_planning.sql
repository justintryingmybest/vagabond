-- Planning a trip together: each traveler's answers (free days, home
-- airport, pace, interests, a must-do, a dealbreaker, a budget), suggested
-- stops the group votes on, and "can edit" or "suggest" roles.
--
-- Who sees what:
-- - Free days, home airport, pace, interests and must-do: everyone on the
--   trip, by name.
-- - Dealbreakers: everyone on the trip, without names, in alphabetical order.
-- - Budgets: nobody else. The group gets only the lowest budget given (the
--   level that fits everyone) and how many people gave one.
-- - Someone holding a valid invite link, signed in or not, sees only the
--   trip's name, place, emoji, rough timing, and the first names of the
--   people on it (invite_preview()). Never the plan.
--
-- Nobody reads or writes the new tables directly; the functions below check
-- who you are and the limits. Members with the "suggest" role (stored as
-- 'viewer') can answer, suggest stops, vote on suggestions and on group
-- votes, but can't change the plan itself (save_trip() already refuses them).
--
-- Every write here also touches trip_private.updated_at, so friends' apps
-- reload through the realtime feed they already listen to. Casting a group
-- vote bumps the trip's version, so a friend saving at the same moment
-- re-reads instead of overwriting the vote.
--
-- Safe to apply before or after the app update: older apps don't call any of
-- this, and the new app says "Planning together isn't on yet" until it's in.

-- Tables -------------------------------------------------------------------------

create table trip_plan_answers (
  trip_id uuid references trips on delete cascade,
  user_id uuid references profiles on delete cascade,
  free_days date[] not null default '{}' check (cardinality(free_days) <= 120),
  home text check (home ~ '^[A-Z]{3}$'),
  pace text check (pace in ('relaxed', 'balanced', 'packed')),
  interests text[] not null default '{}' check (cardinality(interests) <= 8),
  must_do text check (char_length(must_do) between 1 and 120),
  avoid text check (char_length(avoid) between 1 and 120),
  budget smallint check (budget between 1 and 3),
  updated_at timestamptz not null default now(),
  primary key (trip_id, user_id)
);

create table trip_suggestions (
  id uuid primary key default gen_random_uuid(),
  trip_id uuid not null references trips on delete cascade,
  by_id uuid not null references profiles on delete cascade,
  day_id text not null check (char_length(day_id) between 1 and 64),
  stop jsonb not null check (octet_length(stop::text) <= 2000),
  instead_of text check (char_length(instead_of) between 1 and 64),
  up uuid[] not null default '{}',
  down uuid[] not null default '{}',
  status text not null default 'open' check (status in ('open', 'added', 'dismissed')),
  created_at timestamptz not null default now()
);
create index on trip_suggestions (trip_id, created_at);
create index on trip_suggestions (by_id, created_at);

alter table trip_plan_answers enable row level security;
alter table trip_suggestions enable row level security;
-- No policies: only the functions below (and the dashboard) touch these.
revoke all on trip_plan_answers, trip_suggestions from anon, authenticated;
grant all on trip_plan_answers, trip_suggestions to service_role;

-- Helpers ------------------------------------------------------------------------

create or replace function private.trip_role(t uuid) returns member_role
language sql security definer stable set search_path = public as $$
  select role from trip_members where trip_id = t and user_id = auth.uid()
$$;
revoke execute on function private.trip_role(uuid) from public, anon, authenticated;

-- Let friends' apps know something changed.
create or replace function private.touch_trip(t uuid) returns void
language sql security definer set search_path = public as $$
  update trip_private set updated_at = now() where trip_id = t
$$;
revoke execute on function private.touch_trip(uuid) from public, anon, authenticated;

-- A suggested stop, rebuilt from only the fields it may have.
create or replace function private.clean_suggested_stop(s jsonb) returns jsonb
language plpgsql immutable set search_path = public, private as $$
declare
  title text := private.clean_text(s->>'title', 80);
  kind text := coalesce(s->>'kind', 'place');
  lat numeric;
  lng numeric;
  tags jsonb;
begin
  if char_length(title) < 2 then raise exception 'give the stop a name'; end if;
  if kind not in ('place', 'food', 'excursion') then kind := 'place'; end if;
  begin
    lat := (s->'location'->>'lat')::numeric;
    lng := (s->'location'->>'lng')::numeric;
  exception when others then
    raise exception 'the stop needs a place on the map';
  end;
  if lat is null or lng is null or lat not between -90 and 90 or lng not between -180 and 180 then
    raise exception 'the stop needs a place on the map';
  end if;
  select coalesce(jsonb_agg(distinct x), '[]'::jsonb) into tags
    from jsonb_array_elements_text(case when jsonb_typeof(s->'tags') = 'array' then s->'tags' else '[]'::jsonb end) x
    where x in ('history', 'outdoors', 'museums', 'culinary', 'nightlife', 'art', 'shopping', 'relaxation');
  return jsonb_strip_nulls(jsonb_build_object(
    'title', title,
    'kind', kind,
    'location', jsonb_build_object('lat', round(lat, 6), 'lng', round(lng, 6)),
    'tags', tags,
    'startTime', case when s->>'startTime' ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$' then s->>'startTime' end,
    'placeId', case when s->>'placeId' ~ '^[A-Za-z0-9_-]{1,80}$' then s->>'placeId' end));
end $$;
revoke execute on function private.clean_suggested_stop(jsonb) from public, anon, authenticated;

-- Reading ------------------------------------------------------------------------

-- What the group sees, for members only. `mine` is the caller's own answers.
create or replace function group_plan(trip uuid) returns jsonb
language plpgsql security definer stable set search_path = public, private as $$
declare
  me uuid := auth.uid();
begin
  if me is null or not private.is_trip_member(trip) then
    raise exception 'only people on this trip can see its plan';
  end if;
  return jsonb_build_object(
    'people', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'user_id', m.user_id,
        'answered', a.user_id is not null and (cardinality(a.free_days) > 0 or cardinality(a.interests) > 0),
        'free_days', coalesce(to_jsonb(a.free_days), '[]'::jsonb),
        'home', a.home,
        'pace', a.pace,
        'interests', coalesce(to_jsonb(a.interests), '[]'::jsonb),
        'must_do', a.must_do)) order by m.joined_at)
      from trip_members m
      left join trip_plan_answers a on a.trip_id = m.trip_id and a.user_id = m.user_id
      where m.trip_id = trip), '[]'::jsonb),
    'avoid', coalesce((
      select jsonb_agg(a.avoid order by a.avoid)
      from trip_plan_answers a join trip_members m on m.trip_id = a.trip_id and m.user_id = a.user_id
      where a.trip_id = trip and a.avoid is not null), '[]'::jsonb),
    'budget', (
      select min(a.budget)
      from trip_plan_answers a join trip_members m on m.trip_id = a.trip_id and m.user_id = a.user_id
      where a.trip_id = trip),
    'budget_count', (
      select count(a.budget)
      from trip_plan_answers a join trip_members m on m.trip_id = a.trip_id and m.user_id = a.user_id
      where a.trip_id = trip),
    'mine', (
      select jsonb_strip_nulls(jsonb_build_object(
        'free_days', to_jsonb(a.free_days), 'home', a.home, 'pace', a.pace,
        'interests', to_jsonb(a.interests), 'must_do', a.must_do, 'avoid', a.avoid, 'budget', a.budget))
      from trip_plan_answers a where a.trip_id = trip and a.user_id = me),
    'suggestions', coalesce((
      select jsonb_agg(jsonb_strip_nulls(jsonb_build_object(
        'id', s.id, 'by_id', s.by_id, 'day_id', s.day_id, 'stop', s.stop, 'instead_of', s.instead_of,
        'up', to_jsonb(s.up), 'down', to_jsonb(s.down), 'status', s.status, 'created_at', s.created_at))
        order by s.created_at)
      from trip_suggestions s
      where s.trip_id = trip and (s.status = 'open' or s.created_at > now() - interval '30 days')), '[]'::jsonb));
end $$;

-- What an invite link shows before joining. Works signed out: the code is
-- 128 random bits, and this shows nothing of the plan.
create or replace function invite_preview(code text) returns jsonb
language sql security definer stable set search_path = public as $$
  select jsonb_build_object(
    'title', t.doc->>'title',
    'destination', t.doc->>'destination',
    'cover_emoji', t.doc->>'coverEmoji',
    'start_date', case when jsonb_array_length(coalesce(t.doc->'days', '[]'::jsonb)) > 0 then t.doc->>'startDate' end,
    'rough_month', t.doc->>'roughMonth',
    'organizer', split_part(p.name, ' ', 1),
    'people', coalesce((
      select jsonb_agg(split_part(pp.name, ' ', 1) order by m.joined_at)
      from trip_members m join profiles pp on pp.id = m.user_id
      where m.trip_id = t.id), '[]'::jsonb))
  from trip_invites i
  join trips t on t.id = i.trip_id
  join profiles p on p.id = t.author_id
  where char_length(invite_preview.code) between 16 and 64
    and i.code = invite_preview.code
    and i.created_at > now() - interval '14 days'
    and t.hidden_at is null
  limit 1
$$;

-- Writing ------------------------------------------------------------------------

-- Save the caller's own answers. Text is one line of plain text.
create or replace function save_plan_answers(trip uuid, answers jsonb) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  days date[];
  ints text[];
  must text := nullif(private.clean_text(answers->>'mustDo', 120), '');
  avoid_text text := nullif(private.clean_text(answers->>'avoid', 120), '');
  b smallint;
begin
  if me is null or not private.is_trip_member(trip) then raise exception 'join the trip first'; end if;
  if octet_length(answers::text) > 8000 then raise exception 'that''s too much to save'; end if;
  select coalesce(array_agg(distinct d::date order by d::date), '{}') into days
    from jsonb_array_elements_text(case when jsonb_typeof(answers->'freeDays') = 'array' then answers->'freeDays' else '[]'::jsonb end) d
    where d ~ '^\d{4}-\d{2}-\d{2}$';
  if cardinality(days) > 120 then days := days[1:120]; end if;
  select coalesce(array_agg(distinct x), '{}') into ints
    from jsonb_array_elements_text(case when jsonb_typeof(answers->'interests') = 'array' then answers->'interests' else '[]'::jsonb end) x
    where x in ('history', 'outdoors', 'museums', 'culinary', 'nightlife', 'art', 'shopping', 'relaxation');
  b := case when answers->>'budget' in ('1', '2', '3') then (answers->>'budget')::smallint end;
  insert into trip_plan_answers (trip_id, user_id, free_days, home, pace, interests, must_do, avoid, budget, updated_at)
  values (
    trip, me, days,
    case when answers->>'home' ~ '^[A-Z]{3}$' then answers->>'home' end,
    case when answers->>'pace' in ('relaxed', 'balanced', 'packed') then answers->>'pace' end,
    ints, must, avoid_text, b, now())
  on conflict (trip_id, user_id) do update set
    free_days = excluded.free_days, home = excluded.home, pace = excluded.pace,
    interests = excluded.interests, must_do = excluded.must_do, avoid = excluded.avoid,
    budget = excluded.budget, updated_at = now();
  perform private.touch_trip(trip);
end $$;

-- Suggest a stop. Anyone on the trip; 50 a day per person, 200 open per trip.
create or replace function suggest_stop(trip uuid, day text, stop jsonb, instead_of text default null) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  sid uuid;
begin
  if me is null or not private.is_trip_member(trip) then raise exception 'join the trip first'; end if;
  if (select count(*) from trip_suggestions where by_id = me and created_at > now() - interval '1 day') >= 50 then
    raise exception 'too many suggestions today, try again tomorrow';
  end if;
  if (select count(*) from trip_suggestions where trip_id = suggest_stop.trip and status = 'open') >= 200 then
    raise exception 'this trip has a lot of open suggestions; add or dismiss some first';
  end if;
  insert into trip_suggestions (trip_id, by_id, day_id, stop, instead_of, up)
  values (trip, me, left(day, 64), private.clean_suggested_stop(stop), nullif(left(instead_of, 64), ''), array[me])
  returning id into sid;
  perform private.touch_trip(trip);
  return sid;
end $$;

-- Vote on a suggestion: 'up' (want it), 'down' (keep the plan) or 'none'.
create or replace function vote_suggestion(suggestion uuid, vote text) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  t uuid;
begin
  select trip_id into t from trip_suggestions where id = suggestion and status = 'open';
  if me is null or t is null or not private.is_trip_member(t) then raise exception 'that suggestion isn''t open'; end if;
  if vote not in ('up', 'down', 'none') then raise exception 'vote up, down or none'; end if;
  update trip_suggestions set
    up = array_remove(up, me) || case when vote = 'up' then array[me] else '{}'::uuid[] end,
    down = array_remove(down, me) || case when vote = 'down' then array[me] else '{}'::uuid[] end
  where id = suggestion;
  perform private.touch_trip(t);
end $$;

-- Mark a suggestion added or dismissed: people who can edit the plan, or the
-- person who suggested it (to withdraw it).
create or replace function close_suggestion(suggestion uuid, status text) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  s trip_suggestions;
begin
  select * into s from trip_suggestions where id = suggestion;
  if me is null or s.id is null or not private.is_trip_member(s.trip_id) then raise exception 'that suggestion isn''t there'; end if;
  if close_suggestion.status not in ('added', 'dismissed') then raise exception 'add or dismiss'; end if;
  if not (private.can_edit_trip(s.trip_id) or (s.by_id = me and close_suggestion.status = 'dismissed')) then
    raise exception 'only people who can edit the plan can add suggestions';
  end if;
  update trip_suggestions set status = close_suggestion.status where id = suggestion;
  perform private.touch_trip(s.trip_id);
end $$;

-- Cast a vote on one of the trip's group votes. Works for every member,
-- including those who can only suggest. Picking the same option again takes
-- the vote back.
create or replace function cast_trip_vote(trip uuid, vote_id text, option_id text) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me text := auth.uid()::text;
  d jsonb;
begin
  if me is null or not private.is_trip_member(trip) then raise exception 'join the trip first'; end if;
  select doc into d from trip_private where trip_id = trip for update;
  if jsonb_typeof(d->'votes') <> 'array' then raise exception 'that vote isn''t there'; end if;
  if not exists (select 1 from jsonb_array_elements(d->'votes') v
                 where v->>'id' = vote_id and coalesce((v->>'closed')::boolean, false) = false
                   and exists (select 1 from jsonb_array_elements(v->'options') o where o->>'id' = option_id)) then
    raise exception 'that vote is closed or isn''t there';
  end if;
  d := jsonb_set(d, '{votes}', (
    select jsonb_agg(case when v->>'id' <> vote_id then v else jsonb_set(v, '{options}', (
      select jsonb_agg(jsonb_set(o, '{voterIds}', (
        select coalesce(jsonb_agg(x), '[]'::jsonb) from jsonb_array_elements_text(coalesce(o->'voterIds', '[]'::jsonb)) x where x <> me
      ) || case
        when o->>'id' = option_id and not (coalesce(o->'voterIds', '[]'::jsonb) ? me) then jsonb_build_array(me)
        else '[]'::jsonb end) order by oi)
      from jsonb_array_elements(v->'options') with ordinality as oo(o, oi))) end order by vi)
    from jsonb_array_elements(d->'votes') with ordinality as vv(v, vi)));
  update trip_private set doc = d, updated_at = now() where trip_id = trip;
  update trips set version = version + 1 where id = trip;
end $$;

-- The organizer sets a friend to "can edit" ('editor') or "suggest" ('viewer').
create or replace function set_member_role(trip uuid, member uuid, role member_role) returns void
language plpgsql security definer set search_path = public, private as $$
begin
  if not exists (select 1 from trips where id = trip and author_id = auth.uid()) then
    raise exception 'only the organizer can change who edits';
  end if;
  if set_member_role.role not in ('editor', 'viewer') then raise exception 'pick can edit or suggest'; end if;
  update trip_members set role = set_member_role.role
    where trip_id = trip and user_id = member and trip_members.role <> 'owner';
  perform private.touch_trip(trip);
end $$;

-- Clean up a traveler's answers when they leave a trip.
create or replace function forget_plan_answers() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from trip_plan_answers where trip_id = old.trip_id and user_id = old.user_id;
  return old;
end $$;
create trigger forget_plan_answers after delete on trip_members
  for each row execute function forget_plan_answers();
revoke execute on function forget_plan_answers() from public, anon, authenticated;

-- API access ------------------------------------------------------------------------

revoke execute on function group_plan(uuid) from public, anon;
revoke execute on function invite_preview(text) from public;
revoke execute on function save_plan_answers(uuid, jsonb) from public, anon;
revoke execute on function suggest_stop(uuid, text, jsonb, text) from public, anon;
revoke execute on function vote_suggestion(uuid, text) from public, anon;
revoke execute on function close_suggestion(uuid, text) from public, anon;
revoke execute on function cast_trip_vote(uuid, text, text) from public, anon;
revoke execute on function set_member_role(uuid, uuid, member_role) from public, anon;

grant execute on function group_plan(uuid) to authenticated, service_role;
grant execute on function invite_preview(text) to anon, authenticated, service_role;
grant execute on function save_plan_answers(uuid, jsonb) to authenticated, service_role;
grant execute on function suggest_stop(uuid, text, jsonb, text) to authenticated, service_role;
grant execute on function vote_suggestion(uuid, text) to authenticated, service_role;
grant execute on function close_suggestion(uuid, text) to authenticated, service_role;
grant execute on function cast_trip_vote(uuid, text, text) to authenticated, service_role;
grant execute on function set_member_role(uuid, uuid, member_role) to authenticated, service_role;
