# Sample places and tours

Until Google Places and Viator are connected, the Plan tab's "Explore the
area" list, place pages and itinerary suggestions use these made-up guides.

- City guides: Lisbon, Munich, Rome, Kyoto, Barcelona (`<city>.ts`). Any other
  area gets `generic.ts`, placed around the middle of the drawn area.
- Restaurant, bar, café and tour names and every review are invented, so no
  real business shows a fake rating. Landmarks keep their real names; their
  ratings are still samples. Everything shows a "SAMPLE" tag (`SampleTag` in
  `src/components/place-ui.tsx`).
- `build.ts` turns the compact entries into `PlaceDetails`, the same shape a
  live provider returns (`src/integrations/types.ts`). To go live, write a
  provider for that interface and swap it in `src/integrations/index.ts`.
- `photos.ts` maps photo keys to bundled images in `assets/sample-places`
  with their credits. Strip metadata (EXIF, GPS) before adding a photo. Keys with
  no photo show a colored placeholder with the category's icon.

Notes for the live version (Google terms, free limits) are in the project's
memory under "places-data".
