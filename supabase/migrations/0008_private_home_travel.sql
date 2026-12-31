-- Flights to and from a traveler's home ("Leaving from" on the Plan tab)
-- reveal where they live. The app keeps them in trip_private (members only)
-- and leaves them out of trips.doc; this makes the database enforce it too:
-- on every save, any stop marked "homeTravel" is removed from the shared doc.
--
-- Safe to apply before or after the app update: older apps never send it.

create or replace function strip_home_travel(d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when coalesce(jsonb_typeof(d->'days'), '') <> 'array' then d
  else d || jsonb_build_object('days', coalesce((
    select jsonb_agg(
      case when coalesce(jsonb_typeof(day->'stops'), '') <> 'array' then day
      else day || jsonb_build_object('stops', coalesce((
        select jsonb_agg(s order by si)
        from jsonb_array_elements(day->'stops') with ordinality as x(s, si)
        where coalesce(jsonb_typeof(s), '') <> 'object' or coalesce(s->>'homeTravel', 'false') = 'false'), '[]'::jsonb))
      end
      order by di)
    from jsonb_array_elements(d->'days') with ordinality as y(day, di)), '[]'::jsonb))
  end
$$;

create or replace function strip_private_from_trip() returns trigger
language plpgsql set search_path = public as $$
begin
  new.doc := strip_home_travel(clean_trip_reviews(strip_private_anchor(public_trip_doc(new.doc))));
  return new;
end $$;

revoke execute on function strip_private_from_trip() from public, anon, authenticated;
