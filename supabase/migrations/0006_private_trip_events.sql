-- Trips built around a fixed event (a wedding, a concert, a conference).
--
-- The app keeps a private event's real name, venue, notes and exact pin in
-- trip_private (members only) and writes a stripped copy into trips.doc.
-- This makes the database enforce the same thing, so a buggy or modified
-- client can't publish them: on every save, a private event (any event not
-- explicitly marked "private": false) keeps only its kind, date, times and
-- town/area, its title becomes the kind ("Wedding"), and its stops lose their
-- notes and have their pin rounded to about 10 km.

create or replace function anchor_label(kind text) returns text
language sql immutable set search_path = public as $$
  select case kind
    when 'wedding' then 'Wedding'
    when 'celebration' then 'Celebration'
    when 'concert' then 'Concert'
    when 'sports' then 'Game or race'
    when 'conference' then 'Conference'
    else 'Event'
  end
$$;

create or replace function rough_location(p jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when jsonb_typeof(p->'lat') = 'number' and jsonb_typeof(p->'lng') = 'number'
    then jsonb_build_object('lat', round((p->>'lat')::numeric, 1), 'lng', round((p->>'lng')::numeric, 1))
    else jsonb_build_object('lat', 0, 'lng', 0)
  end
$$;

create or replace function strip_private_anchor(d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  with a as (
    select d->'anchor' as anchor,
           anchor_label(d->'anchor'->>'kind') as label
  )
  select case
    when coalesce(jsonb_typeof(a.anchor), '') <> 'object' or a.anchor->>'private' = 'false' then d
    else d || jsonb_build_object(
      'anchor', jsonb_strip_nulls(jsonb_build_object(
        'id', a.anchor->'id',
        'kind', a.anchor->'kind',
        'title', a.label,
        'date', a.anchor->'date',
        'startTime', a.anchor->'startTime',
        'endTime', a.anchor->'endTime',
        'area', case when jsonb_typeof(a.anchor->'area') = 'string' then to_jsonb(left(a.anchor->>'area', 80)) end,
        'location', rough_location(a.anchor->'location'),
        'private', true)),
      'days', coalesce((
        select jsonb_agg(
          case when day->>'title' = a.anchor->>'title'
            then day || jsonb_build_object('title', a.label) else day end
          || jsonb_build_object('stops', coalesce((
            select jsonb_agg(
              case when s->>'anchorId' = a.anchor->>'id'
                then (s - 'notes') || jsonb_build_object('title', a.label, 'location', rough_location(s->'location'))
                else s end
              order by si)
            from jsonb_array_elements(case when jsonb_typeof(day->'stops') = 'array' then day->'stops' else '[]'::jsonb end)
              with ordinality as x(s, si)), '[]'::jsonb))
          order by di)
        from jsonb_array_elements(case when jsonb_typeof(d->'days') = 'array' then d->'days' else '[]'::jsonb end)
          with ordinality as y(day, di)), '[]'::jsonb))
  end
  from a
$$;

create or replace function strip_private_from_trip() returns trigger
language plpgsql set search_path = public as $$
begin
  new.doc := strip_private_anchor(public_trip_doc(new.doc));
  return new;
end $$;

revoke execute on function strip_private_from_trip() from public, anon, authenticated;
