-- Questions on a trip: anyone signed in can ask the traveler something on a
-- published trip before they fork it, and the traveler's answer shows under
-- the question for everyone, signed out too.
--
-- This is the first place strangers write text to each other, so:
-- - Nobody reads or writes the tables directly. Everything goes through the
--   functions below, which check who you are, what trip it is, and the limits.
-- - Text is one paragraph of plain text: control and invisible characters are
--   removed and whitespace is collapsed. Questions can't contain links.
--   Questions are 3 to 500 characters, answers up to 1,000.
-- - Limits per person: 20 questions a day, 3 unanswered questions on one trip
--   at a time, 200 answers a day, 20 reports a day. Per trip: 100 new
--   questions a day.
-- - Only the trip's author answers. The author can remove any question on
--   their trip; the person who asked can remove their own.
-- - Anyone signed in can report a question. After 3 different people report
--   it, it's hidden from everyone until an admin looks at it
--   (docs/supabase-setup.md, "Reported questions").
-- - What others see of the person asking: their name, and nothing else.
--
-- Built-in example trips ('t-...') aren't accounts' trips. They take questions
-- only once an admin links one to the account that answers for it, in
-- example_trip_owners (docs/supabase-setup.md, "Questions on example trips").
--
-- Deleting your account removes the questions you asked (and their answers),
-- and the questions on your trips. Deleting a trip removes its questions.
-- Questions on a trip taken off public (or hidden after reports) are kept but
-- not shown to anyone, and come back if it's published again.
--
-- Safe to apply before or after the app update: older apps don't call any of
-- this, and the new app shows "Questions aren't on yet" until it's in.

-- Tables -------------------------------------------------------------------------

create table example_trip_owners (
  trip_id text primary key check (trip_id ~ '^t-[a-z0-9-]{1,40}$'),
  user_id uuid not null references profiles on delete cascade
);
alter table example_trip_owners enable row level security;
revoke all on example_trip_owners from anon, authenticated;
grant all on example_trip_owners to service_role;

-- `trip_id` is text so example trips ('t-croatia-justin') work too.
create table trip_questions (
  id uuid primary key default gen_random_uuid(),
  trip_id text not null check (
    trip_id ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
    or trip_id ~ '^t-[a-z0-9-]{1,40}$'),
  asker_id uuid not null references profiles on delete cascade,
  body text not null check (char_length(body) between 3 and 500),
  answer text check (char_length(answer) between 1 and 1000),
  answered_at timestamptz,
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);
create index on trip_questions (trip_id, created_at);
create index on trip_questions (asker_id, created_at);
create index on trip_questions (answered_at);

create table question_reports (
  question_id uuid references trip_questions on delete cascade,
  reporter_id uuid references profiles on delete cascade,
  reason text not null check (char_length(reason) <= 200),
  created_at timestamptz not null default now(),
  primary key (question_id, reporter_id)
);
create index on question_reports (reporter_id, created_at);

alter table trip_questions enable row level security;
alter table question_reports enable row level security;
-- No policies: only the functions below (and the dashboard) touch these.
revoke all on trip_questions from anon, authenticated;
revoke all on question_reports from anon, authenticated;
grant all on trip_questions to service_role;
grant all on question_reports to service_role;

-- Helpers ------------------------------------------------------------------------

-- One paragraph of plain text.
create or replace function private.clean_text(t text, max int) returns text
language sql immutable set search_path = public as $$
  select btrim(left(btrim(regexp_replace(
    regexp_replace(coalesce(t, ''), '[\x01-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', ' ', 'g'),
    '\s+', ' ', 'g')), max))
$$;

-- Who answers questions on a trip, or null when it doesn't take questions:
-- the author of a public trip, or the account linked to an example trip.
create or replace function private.question_owner(trip text) returns uuid
language sql security definer stable set search_path = public as $$
  select case
    when trip ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then
      (select author_id from trips where id = trip::uuid
        and visibility = 'public' and hidden_at is null and published_at is not null)
    when trip ~ '^t-[a-z0-9-]{1,40}$' then
      (select user_id from example_trip_owners where trip_id = trip)
  end
$$;
revoke execute on function private.question_owner(text) from public, anon, authenticated;
revoke execute on function private.clean_text(text, int) from public, anon, authenticated;

-- Reading ------------------------------------------------------------------------

-- A trip's questions, newest first (at most 100), for its public page. Works
-- signed out. `open` says whether it takes questions; `mine` and `answerer`
-- tell the app which buttons to show.
create or replace function trip_questions(trip text) returns jsonb
language plpgsql security definer stable set search_path = public, private as $$
declare
  me uuid := auth.uid();
  owner uuid;
begin
  if trip is null or char_length(trip) > 40 then return null; end if;
  owner := private.question_owner(trip);
  if owner is null then
    return jsonb_build_object('open', false, 'answerer', false, 'questions', '[]'::jsonb);
  end if;
  return jsonb_build_object(
    'open', true,
    'answerer', me is not null and me = owner,
    'questions', coalesce((
      select jsonb_agg(jsonb_build_object(
          'id', q.id, 'body', q.body, 'answer', q.answer,
          'answered_at', q.answered_at, 'created_at', q.created_at,
          'asker', coalesce(p.name, 'A traveler'),
          'mine', me is not null and q.asker_id = me)
        order by q.created_at desc, q.id desc)
      from (select * from trip_questions where trip_id = trip and hidden_at is null
            order by created_at desc, id desc limit 100) q
      left join profiles p on p.id = q.asker_id), '[]'::jsonb));
end $$;

-- How many questions on your trips are waiting for an answer, by trip.
create or replace function my_waiting_questions() returns jsonb
language sql security definer stable set search_path = public, private as $$
  select coalesce(jsonb_object_agg(trip_id, n), '{}'::jsonb)
  from (select q.trip_id, count(*)::int n from trip_questions q
        where q.answer is null and q.hidden_at is null
          and private.question_owner(q.trip_id) = auth.uid()
        group by q.trip_id) w
$$;

-- Writing ------------------------------------------------------------------------

create or replace function ask_question(trip text, body text) returns uuid
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  owner uuid;
  clean text := private.clean_text(body, 500);
  qid uuid;
begin
  if me is null then raise exception 'sign in first'; end if;
  if trip is null or char_length(trip) > 40 then raise exception 'that trip doesn''t take questions'; end if;
  owner := private.question_owner(trip);
  if owner is null then raise exception 'that trip doesn''t take questions'; end if;
  if owner = me then raise exception 'you can''t ask a question on your own trip'; end if;
  if char_length(clean) < 3 then raise exception 'write a question first'; end if;
  if clean ~* '(https?:|www\.|[a-z0-9-]+\.(com|net|org|io|co|ru|xyz|top|info|biz|link|app|ly|me|gg)\M)' then
    raise exception 'questions can''t contain links';
  end if;
  if (select count(*) from trip_questions where asker_id = me
      and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many questions today, try again tomorrow';
  end if;
  if (select count(*) from trip_questions where asker_id = me and trip_id = trip
      and answer is null and hidden_at is null) >= 3 then
    raise exception 'you have 3 questions waiting on this trip; wait for an answer first';
  end if;
  if (select count(*) from trip_questions where trip_id = trip
      and created_at > now() - interval '1 day') >= 100 then
    raise exception 'this trip has had a lot of questions today, try again tomorrow';
  end if;
  insert into trip_questions (trip_id, asker_id, body) values (trip, me, clean)
    returning id into qid;
  return qid;
end $$;

-- The traveler answers (or changes their answer). An empty answer clears it.
create or replace function answer_question(question uuid, answer text) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  q trip_questions;
  clean text := private.clean_text(answer, 1000);
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into q from trip_questions where id = question and hidden_at is null;
  if q.id is null or private.question_owner(q.trip_id) is distinct from me then
    raise exception 'only the traveler can answer this question';
  end if;
  if (select count(*) from trip_questions where answered_at > now() - interval '1 day'
      and private.question_owner(trip_id) = me) >= 200 then
    raise exception 'too many answers today, try again tomorrow';
  end if;
  update trip_questions set
    answer = nullif(clean, ''),
    answered_at = case when clean = '' then null else now() end
  where id = question;
end $$;

-- The person who asked, or the traveler, removes a question.
create or replace function remove_question(question uuid) returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  q trip_questions;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into q from trip_questions where id = question;
  if q.id is null then return; end if;
  if q.asker_id <> me and private.question_owner(q.trip_id) is distinct from me then
    raise exception 'only the person who asked, or the traveler, can remove this';
  end if;
  delete from trip_questions where id = question;
end $$;

create or replace function report_question(question uuid, reason text default '') returns void
language plpgsql security definer set search_path = public, private as $$
declare
  me uuid := auth.uid();
  q trip_questions;
begin
  if me is null then raise exception 'sign in first'; end if;
  select * into q from trip_questions where id = question and hidden_at is null;
  if q.id is null or private.question_owner(q.trip_id) is null then
    raise exception 'that question isn''t shown';
  end if;
  if q.asker_id = me then raise exception 'you can''t report your own question'; end if;
  if (select count(*) from question_reports where reporter_id = me
      and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many reports today, try again tomorrow';
  end if;
  insert into question_reports (question_id, reporter_id, reason)
    values (question, me, left(private.clean_text(reason, 200), 200))
    on conflict do nothing;
  if (select count(*) from question_reports where question_id = question) >= 3 then
    update trip_questions set hidden_at = now() where id = question and hidden_at is null;
  end if;
end $$;

-- Cleanup ------------------------------------------------------------------------

-- trip_id is text, so no foreign key: remove a trip's questions when it goes.
create or replace function forget_trip_questions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from trip_questions where trip_id = old.id::text;
  return old;
end $$;
create trigger trip_forget_questions after delete on trips
  for each row execute function forget_trip_questions();

-- An account's own trips go with it (and the trigger above clears their
-- questions). This also clears questions on example trips it answered for.
create or replace function forget_owner_questions() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  delete from trip_questions where trip_id = old.trip_id;
  return old;
end $$;
create trigger example_owner_forget_questions after delete on example_trip_owners
  for each row execute function forget_owner_questions();

revoke execute on function forget_trip_questions() from public, anon, authenticated;
revoke execute on function forget_owner_questions() from public, anon, authenticated;

-- API access ------------------------------------------------------------------------

revoke execute on function trip_questions(text) from public;
grant execute on function trip_questions(text) to anon, authenticated, service_role;
revoke execute on function my_waiting_questions() from public, anon;
grant execute on function my_waiting_questions() to authenticated, service_role;
revoke execute on function ask_question(text, text) from public, anon;
grant execute on function ask_question(text, text) to authenticated, service_role;
revoke execute on function answer_question(uuid, text) from public, anon;
grant execute on function answer_question(uuid, text) to authenticated, service_role;
revoke execute on function remove_question(uuid) from public, anon;
grant execute on function remove_question(uuid) to authenticated, service_role;
revoke execute on function report_question(uuid, text) from public, anon;
grant execute on function report_question(uuid, text) to authenticated, service_role;
