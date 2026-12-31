/**
 * Supabase settings, baked in at build time. The publishable key is meant to
 * ship in apps: row-level security in supabase/migrations decides what each
 * signed-in user can read and write. Never put the secret/service key here.
 */
export const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
export const supabaseKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? '';

/** Where shared links point. */
export const siteUrl = (process.env.EXPO_PUBLIC_SITE_URL ?? 'https://tripfork.app').replace(/\/$/, '');

/**
 * Cloudflare Turnstile site key (public). When set, sign-up, sign-in and
 * password reset ask for a bot check and pass its token to Supabase, which
 * verifies it with the Turnstile secret saved in Supabase's Attack
 * Protection settings. Leave it unset until both keys exist.
 */
export const turnstileSiteKey = process.env.EXPO_PUBLIC_TURNSTILE_SITE_KEY ?? '';

/**
 * Public address of the bucket travelers' photos are uploaded to
 * (migration 0009), ending in "/". Empty without Supabase or over plain http.
 */
export const photoUploadsBase = /^https:\/\//.test(supabaseUrl)
  ? `${supabaseUrl.replace(/\/$/, '')}/storage/v1/object/public/stop-photos/`
  : '';
