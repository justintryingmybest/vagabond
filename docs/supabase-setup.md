# Turn on sign-in and cloud saving (Supabase)

TripFork stores accounts and trips in [Supabase](https://supabase.com). The free plan is enough for the friends beta (500 MB database, 50,000 monthly active users). Free projects pause after a week with no activity; un-pause from the dashboard if that happens. Until the steps below are done, the app runs in demo mode with sample trips, exactly as before.

Takes about 30 minutes, most of it the email setup in step 3.

## 1. Create the project

1. Sign up at https://supabase.com/dashboard (signing in with GitHub is fine) and create a project on the **Free** plan. Name it `tripfork`, pick the region closest to most of your friends, and save the database password in your password manager (the app doesn't need it).
2. Wait a minute or two for the project to finish setting up.

## 2. Create the tables

Already done for the `tripfork` project (wuyowrwdewkrlrlgqneh) on December 30, 2026, up to `0005`; `0006` (private trip events) is applied once its PR merges. For a new project: open **SQL Editor** and run each file in [`supabase/migrations/`](../supabase/migrations/) once, in order (`0001` to `0006`), or use `supabase db push`. `0010` adds traveler profiles (bio), follows and "Want to go" saves; apply it with or before the app update, or Follow and Want to go show an error for signed-in people (visitors keep theirs on the device either way). Then check **Advisors > Security Advisor**: the only warnings left should be the app's own functions (`join_trip`, `trip_invite_code`, `reset_trip_invite`, `my_prefs`, `delete_my_account`, `fork_stats`, `public_trip`, `report_trip`, and from `0010` `follow_traveler`, `save_for_later`, `my_saved_trips`, `following_feed`, `public_profile`), which are meant to be called and check permissions themselves. `0012` adds planning together (each traveler's free days and wishes, suggested stops, "can edit" or "suggest" roles); it adds `group_plan`, `invite_preview`, `save_plan_answers`, `suggest_stop`, `vote_suggestion`, `close_suggestion`, `cast_trip_vote` and `set_member_role` to that list. Until it's applied, the Plan together screens say "Planning together isn't on yet" for signed-in people.

## 3. Sign-in and security settings

Do all of this before friends sign up.

**Email (so people must own the address they sign up with, and can reset a forgotten password).** Supabase's built-in sender only reaches members of your Supabase team, 2 emails an hour, so connect a free sender. Resend's free plan (3,000 emails a month, 100 a day) is plenty:

1. Sign up at https://resend.com, add the domain `tripfork.app`, and add the DNS records it shows (SPF, DKIM, and optionally DMARC) in **Cloudflare > tripfork.app > DNS**. Wait for Resend to show the domain as verified.
2. In Resend, create an API key with "Sending access".
3. In Supabase, **Authentication > Emails > SMTP Settings**: turn on custom SMTP. Host `smtp.resend.com`, port `465`, username `resend`, password = the Resend API key, sender email `hello@tripfork.app`, sender name `TripFork`.
4. **Authentication > Sign In / Providers > Email**: keep Email on, turn **Confirm email** on, and keep **Secure email change** and **Secure password change** on.

**Passwords.** Same page: set **Minimum password length** to `10` (the app asks for 10 too) and **Password requirements** to letters and digits.

**Links.** **Authentication > URL Configuration**: set **Site URL** to `https://tripfork.app` and add `https://tripfork.app/**` under **Redirect URLs** (plus `https://*.workers.dev/**` if you want Cloudflare preview builds to sign in too).

**Everything else off.** Leave **Allow anonymous sign-ins** off and every other provider (phone, social logins) off. Keep the default **Rate Limits** (Authentication > Rate Limits); they cap sign-ups, sign-ins and emails per hour.

What the database already enforces, whatever an app or attacker sends:

- People outside a trip, signed in or not, only see the plan of a published trip. Booking codes, prices, payers, expenses, votes and skips are members-only.
- Other people only ever see your name and username: never your email or your preferences. Signed-in people can see profiles only of people they share a trip with, and of authors of published trips.
- Invite links are 128-bit random codes. They stop working after 14 days, and the trip's author can reset them at once ("Reset invite link" after inviting). Only people who can edit a trip can invite.
- Nobody can add themself to a trip, change someone's role, remove a trip's author, or edit or delete a trip they don't belong to. Only the author can publish.
- Limits against abuse: 50 new trips a day per person, 30 trips joined a day, 10 reports a day, 200 KB per trip, and fork counts count each person once.
- Booking links on published trips must be plain `https://` links; `javascript:`, `data:`, `http:` and other schemes are dropped on save. The app also refuses to open anything else and shows the site's name on every Book button.
- Signed-out visitors can't list trips or profiles. A public link (`/t/<slug>`) loads only that one trip, its author's name and username, and its fork count, through `public_trip()`.
- Anyone signed in can report someone else's published trip. Three different people reporting it hides it from everyone but its members until you review it (below).
- **Delete my account** (Profile) removes the account, its profile, its trips and its place on other people's trips.

**Limit how much one request can read.** **Project Settings > Data API > Max rows**: set it to `300` (the app never asks for more), so nobody can pull thousands of public trips in one request.

**Bot check (Cloudflare Turnstile), before sharing beyond friends.** The app is built for it; only the keys are missing. Do the steps in this order, or sign-in breaks:

1. In Cloudflare, **Turnstile > Add widget**: name `TripFork`, hostnames `tripfork.app` and `www.tripfork.app`, mode **Managed**. Copy the **site key** and the **secret key**.
2. Add the build variable `EXPO_PUBLIC_TURNSTILE_SITE_KEY` = the site key (same place as the Supabase variables in step 4), then retry the latest build and wait for it to go live. The sign-in form now shows the check.
3. In Supabase, **Authentication > Attack Protection** (called Bot and Abuse Protection in some versions): turn on **Enable CAPTCHA protection**, pick **Turnstile**, paste the **secret key**, save.

From then on Supabase refuses sign-up, sign-in and password reset without a fresh check. iPhone builds need the same `EXPO_PUBLIC_TURNSTILE_SITE_KEY` in `.env.local` or the EAS build settings.

**Reported trips.** Reports go in the `trip_reports` table (**Table Editor**). A trip with 3 reports gets a `hidden_at` date in `trips` and disappears for everyone outside it. To bring one back after checking it, run this in **SQL Editor**, with the trip's id:

```sql
update trips set hidden_at = null where id = '<trip id>';
delete from trip_reports where trip_id = '<trip id>';
```

To take one down for good, delete the row in `trips`.

**Reported questions.** People can ask travelers questions on published trips (migration 0011). Reports go in `question_reports`; a question with 3 reports gets a `hidden_at` date in `trip_questions` and disappears for everyone. To bring one back, or remove it for good:

```sql
update trip_questions set hidden_at = null where id = '<question id>';
delete from question_reports where question_id = '<question id>';
-- or, to remove it:
delete from trip_questions where id = '<question id>';
```

**Questions on example trips.** The built-in example trips (`t-croatia-justin`, `t-germany-justin`, `t-california-justin`) aren't stored in the database, so they take questions only once you link each one to the account that answers for it. Find your account's id in **Authentication > Users**, then run:

```sql
insert into example_trip_owners (trip_id, user_id) values
  ('t-croatia-justin', '<your user id>'),
  ('t-germany-justin', '<your user id>'),
  ('t-california-justin', '<your user id>');
```

Deleting a row there removes that trip's questions too. The other sample trips (made-up travelers) never take questions.

Can wait: optional two-step sign-in (TOTP), and leaked-password checks (a paid Supabase feature).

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
| `EXPO_PUBLIC_TURNSTILE_SITE_KEY` | the Turnstile site key (optional; see "Bot check" above) |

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
