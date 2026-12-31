-- Photos of what was ordered, on food stops (src/lib/review.ts, src/lib/photo-upload.ts).
--
-- 1. Stop reviews may now carry "photos": a list of at most 4 entries, each
--    either a photo that ships with the site ("/trips/<folder>/<name>.jpg")
--    or one uploaded to the stop-photos bucket ("upload/<user id>/<photo id>.jpg").
--    Anything else is dropped on save, like the rest of the review.
--
-- 2. A public "stop-photos" bucket. Signed-in travelers upload JPEGs only,
--    at most 1.5 MB, only into their own folder, under a random name, never
--    overwriting. Location and other metadata are removed on the device
--    before upload (src/lib/jpeg-clean.ts). Anyone can view a photo by its
--    exact address (that's how published trips show them), but nobody can
--    list the bucket, except their own folder. Caps: 60 uploads a day and
--    1,000 in all per person, to keep the free storage tier safe.
--
-- Safe to apply before or after the app update: older apps never send photos.

create or replace function clean_review(r jsonb) returns jsonb
language sql immutable set search_path = public as $$
  select case
    when coalesce(jsonb_typeof(r), '') <> 'object' then null
    else nullif(jsonb_strip_nulls(jsonb_build_object(
      'stars', case when jsonb_typeof(r->'stars') = 'number' and round((r->>'stars')::numeric) between 1 and 5
        then to_jsonb(round((r->>'stars')::numeric)::int) end,
      'verdict', case when jsonb_typeof(r->'verdict') = 'string' and r->>'verdict' in ('must', 'skippable')
        then r->'verdict' end,
      'note', clean_note(r->'note', 280),
      'photos', case when jsonb_typeof(r->'photos') = 'array' then (
        select jsonb_agg(p order by first_at)
        from (
          select p, min(i) as first_at
          from jsonb_array_elements(r->'photos') with ordinality as x(p, i)
          where jsonb_typeof(p) = 'string'
            and (p #>> '{}' ~ '^/trips/[a-z0-9-]{1,40}/[a-z0-9-]{1,60}\.(jpg|jpeg|png|webp)$'
              or p #>> '{}' ~ '^upload/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$')
          group by p
          order by min(i)
          limit 4
        ) kept) end)), '{}'::jsonb)
  end
$$;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('stop-photos', 'stop-photos', true, 1572864, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- How many photos someone has uploaded, in all and in the last day. Security
-- definer so the upload policy can count without tripping over its own rules.
create or replace function stop_photo_quota_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select count(*) < 1000 and count(*) filter (where o.created_at > now() - interval '1 day') < 60
  from storage.objects o
  where o.bucket_id = 'stop-photos' and o.owner_id = (select auth.uid())::text
$$;

revoke execute on function stop_photo_quota_ok() from public, anon;
grant execute on function stop_photo_quota_ok() to authenticated;

drop policy if exists "stop photos: upload own" on storage.objects;
create policy "stop photos: upload own" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'stop-photos'
    and name ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.jpg$'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and public.stop_photo_quota_ok()
  );

-- Listing and deleting: only your own folder (used to clean up photos you
-- removed before saving, and before deleting your account).
drop policy if exists "stop photos: see own" on storage.objects;
create policy "stop photos: see own" on storage.objects
  for select to authenticated
  using (bucket_id = 'stop-photos' and owner_id = (select auth.uid())::text);

drop policy if exists "stop photos: delete own" on storage.objects;
create policy "stop photos: delete own" on storage.objects
  for delete to authenticated
  using (bucket_id = 'stop-photos' and owner_id = (select auth.uid())::text);

-- Clean reviews already saved (keeps them as they are; drops nothing valid).
update trips set doc = doc where doc::text ~ '"(review|originReview)"';
