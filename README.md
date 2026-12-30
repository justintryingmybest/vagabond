# TripFork

A social-first trip planner: plan trips by your preferences on a map, plan with friends, then publish the finished trip so others can fork it.

Product plan: [TripFork: Product & Technical Plan](https://claude.ai/artifact/YBQZp4H9gTPvd5pUXsrwSw)

## Status

Early scaffold for the friend-group beta. iOS and web first.

What works now:

- **Accounts and cloud saving:** sign up with email and password; trips save to Supabase and sync live between friends on the same trip; invite links (`/join/<code>`) add friends to a trip. Without Supabase settings, or via "Explore with sample trips", the app runs on sample data in memory. Setup: [docs/supabase-setup.md](docs/supabase-setup.md)

- **Trips:** your upcoming and published trips
- **Trip detail:** days, stops on a map with the route, daily weather, booking status and who owns each booking
- **Co-tripping:** skip a stop ("I'll skip this"), mark link-out bookings as booked, vote on options, and see who owes whom (people who skipped a stop don't pay for it)
- **Discover and fork:** browse published trips and fork one into your own editable copy, credited to the author
- **Maps:** real maps on every trip day (Apple Maps on iOS; MapLibre with free OpenFreeMap tiles on web, no API keys)
- **Plan by drawing:** draw one or more areas on the map, pick dates, length, and interests, and get proposed itineraries: the most-forked community trips in those areas, top-rated places, and a tour-a-day plan built on bookable excursions
- **Weather:** daily forecast per trip day from Open-Meteo (seasonal estimate beyond 16 days), with suggestions to swap a rainy outdoor day with a drier one or keep an indoor backup
- **Passport and badges:** passport stamps for each country, badges for countries, continents, miles, forks, and group trips, plus points and rankings among travelers (Profile tab)
- **Preferences:** interests, hotels vs Airbnb vs hostels, and hotel loyalty programs (World of Hyatt, Marriott Bonvoy, Hilton Honors, IHG, Accor); plans suggest a place to stay that favors programs you belong to
- **Trending and events:** Discover shows trips trending this week (recent forks), trips built around events like Oktoberfest and music festivals, and the most forked of all time; Plan labels trending and event trips too

Not built yet: offline editing, two-step sign-in, AI trip drafting (rules for any AI feature: [docs/ai-safety.md](docs/ai-safety.md)), recap images, and the real partner APIs. Places, excursions, and flights use mocks in `src/integrations/mock.ts` until the paid APIs are priced out.

## Run it

```bash
npm install
npm run web        # opens in the browser
npm run ios        # needs a Mac with Xcode, or scan the QR code with Expo Go on an iPhone
```

Checks:

```bash
npm test           # cost splitting, geometry, weather tips, proposals
npm run typecheck
```

## Website (beta)

The live site is https://tripfork.app, hosted free on Cloudflare Workers (static assets, the `vagabond` Worker). Every push to `main` deploys it, and other branches get preview builds.

Cloudflare settings (Workers & Pages > vagabond > Settings > Build):

| Setting | Value |
| --- | --- |
| Git repository | `justintryingmybest/vagabond`, production branch `main` |
| Build command | leave empty (`wrangler.jsonc` runs the build) |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` |
| Build variable | `NODE_VERSION` = `22` |

`wrangler.jsonc` builds the site (`npm ci && npx expo export --platform web`), serves `./dist`, and answers unknown paths like `/trip/123` with `index.html` (`not_found_handling: single-page-application`), so the app's router handles them. Don't add a `404.html` to the build.

Domain: `tripfork.app` is registered at GoDaddy, with its nameservers pointed at Cloudflare. Add `tripfork.app` and `www.tripfork.app` under the Worker's Settings > Domains & Routes > Custom domain; Cloudflare creates the DNS records and HTTPS certificate.

Sign-in on the site turns on once `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are set as build variables in Cloudflare (vagabond > Settings > Build > Variables and secrets) (see [docs/supabase-setup.md](docs/supabase-setup.md)). Until then it runs in demo mode on sample data.

## Layout

| Path | What's there |
| --- | --- |
| `src/app/` | Screens (Expo Router). `(tabs)/` holds Trips, Plan, Discover, Profile; `trip/[id].tsx` is the trip page |
| `src/lib/types.ts` | Domain model: Trip, Day, Stop, Booking, Vote, Expense |
| `src/lib/costs.ts` | Cost splitting and settle-up |
| `src/data/` | Sign-in (`auth.tsx`), the trip store with its demo and Supabase backends (`trip-store.tsx`), sample data |
| `src/lib/trip-ops.ts` | Trip edits shared by both backends, and the database row mapping |
| `src/integrations/` | Interfaces and mocks for places, excursions, flights; Open-Meteo weather |
| `src/components/map/` | Map component: `trip-map.tsx` (iOS) and `trip-map.web.tsx` (web) |
| `src/lib/propose.ts` | Turns drawn areas, dates, and interests into proposed itineraries |
| `src/lib/weather-advice.ts` | Rain-day swap and backup suggestions |
| `src/lib/passport.ts` | Stamps, badges, points, and rankings |
| `src/lib/lodging.ts` | Ranks places to stay by lodging type and loyalty programs |
| `public/_headers` | Security headers for the website (Content-Security-Policy and friends). Add any new API host to `connect-src` |
| `src/lib/safe-url.ts` | The only way the app opens links people typed: https only |
| `supabase/migrations/` | Postgres schema with row-level security (paste into Supabase's SQL Editor) |

## Stack

Expo (React Native) with Expo Router for iOS and web from one codebase. Supabase (Postgres, Auth, Realtime) is the backend; each trip is one JSON document with membership in its own table for access rules. Open-Meteo's free tier is for non-commercial use, so it needs a paid plan before a commercial launch.
