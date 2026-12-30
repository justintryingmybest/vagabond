-- Performance fixes from Supabase's advisor: evaluate auth.uid() once per
-- query instead of once per row, and index trips by author. Same rules as
-- before.
create index if not exists trips_author_id_idx on trips (author_id);

alter policy "authors create trips" on trips
  with check (author_id = (select auth.uid()));
alter policy "authors delete trips" on trips
  using (author_id = (select auth.uid()));
alter policy "leave or remove" on trip_members
  using (
    role <> 'owner'
    and (user_id = (select auth.uid())
         or exists (select 1 from trips where id = trip_id and author_id = (select auth.uid())))
  );
alter policy "users edit own profile" on profiles
  using (id = (select auth.uid())) with check (id = (select auth.uid()));
