# Turn on sign-in and cloud saving (Supabase)

TripFork stores accounts and trips in [Supabase](https://supabase.com). The free plan is enough for the friends beta (500 MB database, 50,000 monthly active users). Free projects pause after a week with no activity; un-pause from the dashboard if that happens. Until the steps below are done, the app runs in demo mode with sample trips, exactly as before.

Takes about 10 minutes.

## 1. Create the project

1. Sign up at https://supabase.com/dashboard (signing in with GitHub is fine) and create a project on the **Free** plan. Name it `tripfork`, pick the region closest to most of your friends, and save the database password in your password manager (the app doesn't need it).
2. Wait a minute or two for the project to finish setting up.

## 2. Create the tables

1. Open **SQL Editor**, start a new query, paste the whole of [`supabase/migrations/0001_init.sql`](../supabase/migrations/0001_init.sql), and click **Run**. It should say "Success. No rows returned".
2. Run it only once. To start over, use a fresh project.
3. If you ran an earlier copy of that file before December 30, 2026 (one without a `trip_private` table), also run [`supabase/patches/2026-12-30-private-trip-details.sql`](../supabase/patches/2026-12-30-private-trip-details.sql). It moves booking details, expenses and votes into the members-only table. Running it twice does no harm.

## 3. Sign-in settings

Supabase's built-in email sender only delivers to members of your Supabase team and only 2 emails an hour, so for the beta, accounts are email + password with no confirmation email:

1. **Authentication > Sign In / Providers > Email**: keep Email enabled, turn **Confirm email** off, and save.
2. **Authentication > URL Configuration**: set **Site URL** to `https://tripfork.app` and add `https://tripfork.app/**` under **Redirect URLs** (plus `https://*.workers.dev/**` if you want Cloudflare preview builds to sign in too).

Later, to send real emails (confirmations, password resets, magic links), connect a free email sender such as Resend or Brevo under **Authentication > Emails > SMTP Settings**, then turn Confirm email back on. The app already handles the "check your email" step.

## 4. Connect the app

From **Project Settings > API Keys**, copy:

- the **Project URL** (looks like `https://abcd1234.supabase.co`; also shown under Project Settings > Data API)
- the **publishable** key (starts with `sb_publishable_`)

Both are safe to be public: the database's row-level security decides what each person can read and change. Never use the **secret** key (`sb_secret_...`) anywhere in the app or repo.

**Website:** the site is built and hosted by Cloudflare (a Worker serving static files). In Cloudflare, open **Workers & Pages > vagabond > Settings > Build > Variables and secrets** and add two build variables:

| Name | Value |
| --- | --- |
| `EXPO_PUBLIC_SUPABASE_URL` | the Project URL |
| `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | the publishable key |

Use the **Build** variables, not the runtime "Variables and Secrets" further up in Settings, which the build can't see. The values are baked in when the site is built, so retry the latest build from **Deployments** afterwards.

**Running locally / iPhone builds:** copy `.env.example` to `.env.local` and fill in the same two values.

## What friends can do once it's on

- Create an account with a name, username, email and password.
- Their trips save to their account and show up on any device they sign in on.
- **Invite friends** on a trip page shares a link (`tripfork.app/join/...`). Whoever opens it signs in and joins the trip as an editor. Everyone on a trip sees the others' votes, skips and bookings appear live.
- Only the person who created a trip can publish it. People outside the trip, signed in or not, only ever get the plan: places, times and booking links. Confirmation codes, prices, who paid, expenses, who owes whom, votes and who skips what stay with the trip's members, enforced by the database. Forks copy only the plan.
- Published trips show in Discover for everyone signed in, and can be shared with the **Share** button.
- Without an account, "Explore with sample trips" still opens the demo.

## Testing locally without a Supabase account

With Docker installed: `npx supabase init`, copy the migration into `supabase/migrations/`, `npx supabase start`, and put the printed API URL and publishable key in `.env.local`. Local projects don't require email confirmation.
