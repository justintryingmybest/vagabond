# TripFork

A social-first trip planner: plan trips by your preferences on a map, plan with friends, then publish the finished trip so others can fork it.

Product plan: [TripFork: Product & Technical Plan](https://claude.ai/artifact/YBQZp4H9gTPvd5pUXsrwSw)

## Status

Early scaffold for the friend-group beta. iOS and web first.

What works now (on sample data, stored in memory):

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

Not built yet: sign-in and Supabase sync, AI trip drafting, recap images, and the real partner APIs. Places, excursions, and flights use mocks in `src/integrations/mock.ts` until the paid APIs are priced out.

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

`wrangler.jsonc` builds the site (`npm ci && npx expo export --platform web`), serves `./dist`, and to answer unknown paths like `/trip/123` with `index.html` (`not_found_handling: single-page-application`), so the app's router handles them. Don't add a `404.html` to the build.

Domain: `tripfork.app` is registered at GoDaddy, with its nameservers pointed at Cloudflare. Add `tripfork.app` and `www.tripfork.app` under the Worker's Settings > Domains & Routes > Custom domain; Cloudflare creates the DNS records and HTTPS certificate.

The site still runs on sample data kept in the browser's memory, so a refresh resets it and testers don't see each other's changes until sign-in and Supabase sync land.

## Layout

| Path | What's there |
| --- | --- |
| `src/app/` | Screens (Expo Router). `(tabs)/` holds Trips, Plan, Discover, Profile; `trip/[id].tsx` is the trip page |
| `src/lib/types.ts` | Domain model: Trip, Day, Stop, Booking, Vote, Expense |
| `src/lib/costs.ts` | Cost splitting and settle-up |
| `src/data/` | Sample data and the in-memory trip store |
| `src/integrations/` | Interfaces and mocks for places, excursions, flights; Open-Meteo weather |
| `src/components/map/` | Map component: `trip-map.tsx` (iOS) and `trip-map.web.tsx` (web) |
| `src/lib/propose.ts` | Turns drawn areas, dates, and interests into proposed itineraries |
| `src/lib/weather-advice.ts` | Rain-day swap and backup suggestions |
| `src/lib/passport.ts` | Stamps, badges, points, and rankings |
| `src/lib/lodging.ts` | Ranks places to stay by lodging type and loyalty programs |
| `supabase/migrations/` | Postgres schema for when the backend goes live |

## Stack

Expo (React Native) with Expo Router for iOS and web from one codebase. Supabase (Postgres + PostGIS) is the planned backend. Open-Meteo's free tier is for non-commercial use, so it needs a paid plan before a commercial launch.
