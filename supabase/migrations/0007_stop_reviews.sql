-- Travelers' own ratings and blurbs (src/lib/review.ts):
-- - stops: review {stars 1-5, verdict "must"/"skippable", note}, and on a
--   forked trip originReview, the original traveler's;
-- - days: blurb, and on a fork originBlurb;
-- - the trip: blurb, and on a fork origin {authorName, blurb}.
-- They're public on published trips, so the database cleans them on every
-- save, whatever the app sent: unknown fields are dropped, stars must be
-- whole numbers 1 to 5, the verdict one of the two words, and text becomes
-- one line of plain text (control characters and invisible text-direction
-- marks become spaces), at most 280 characters for stops and days, 600 for
-- the trip and 60 for a name. Anything with nothing valid left is removed.
--
-- Safe to apply before or after the app update: older apps never send these.

create or replace function clean_note(t jsonb, max_len int) returns jsonb
language sql immutable set search_path = public as $$
  select case when jsonb_typeof(t) = 'string' then to_jsonb(nullif(btrim(left(btrim(regexp_replace(
    regexp_replace(t #>> '{}', '[\x01-\x1f\x7f-\x9f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]', ' ', 'g'),
    '\s+', ' ', 'g')), max_len)), '')) end
$$;

create or replace function clean_review(r jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when coalesce(jsonb_typeof(r), '') <> 'object' then null
    else nullif(jsonb_strip_nulls(jsonb_build_object(
      'stars', case when jsonb_typeof(r->'stars') = 'number' and round((r->>'stars')::numeric) between 1 and 5
        then to_jsonb(round((r->>'stars')::numeric)::int) end,
      'verdict', case when jsonb_typeof(r->'verdict') = 'string' and r->>'verdict' in ('must', 'skippable')
        then r->'verdict' end,
      'note', clean_note(r->'note', 280))), '{}'::jsonb)
  end
$$;

-- Sets key k to v, or removes it when v is null.
create or replace function put_or_drop(o jsonb, k text, v jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when v is null or v = 'null'::jsonb then o - k else o || jsonb_build_object(k, v) end
$$;

create or replace function clean_trip_reviews(d jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case when coalesce(jsonb_typeof(d), '') <> 'object' then d
  else put_or_drop(put_or_drop(
    put_or_drop(d, 'blurb', clean_note(d->'blurb', 600)),
    'origin', case when clean_note(d->'origin'->'authorName', 60) is not null then jsonb_strip_nulls(jsonb_build_object(
      'authorName', clean_note(d->'origin'->'authorName', 60),
      'blurb', clean_note(d->'origin'->'blurb', 600))) end),
    'days', case when coalesce(jsonb_typeof(d->'days'), '') = 'array' then coalesce((
      select jsonb_agg(
        case when coalesce(jsonb_typeof(day), '') <> 'object' then day
        else put_or_drop(
          put_or_drop(put_or_drop(day, 'blurb', clean_note(day->'blurb', 280)), 'originBlurb', clean_note(day->'originBlurb', 280)),
          'stops', case when coalesce(jsonb_typeof(day->'stops'), '') = 'array' then coalesce((
            select jsonb_agg(
              case when coalesce(jsonb_typeof(s), '') <> 'object' then s
              else put_or_drop(put_or_drop(s, 'review', clean_review(s->'review')), 'originReview', clean_review(s->'originReview'))
              end
              order by si)
            from jsonb_array_elements(day->'stops') with ordinality as x(s, si)), '[]'::jsonb) else day->'stops' end)
        end
        order by di)
      from jsonb_array_elements(d->'days') with ordinality as y(day, di)), '[]'::jsonb) else d->'days' end)
  end
$$;

create or replace function strip_private_from_trip() returns trigger
language plpgsql set search_path = public as $$
begin
  new.doc := clean_trip_reviews(strip_private_anchor(public_trip_doc(new.doc)));
  return new;
end $$;

revoke execute on function strip_private_from_trip() from public, anon, authenticated;

-- Clean anything already saved (there should be nothing yet).
update trips set doc = doc where doc::text ~ '"(review|originReview|blurb|originBlurb|origin)"';
