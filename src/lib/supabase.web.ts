/** Supabase client for the website. Sessions are kept in the browser's localStorage. */
import { createClient } from '@supabase/supabase-js';

import { supabaseKey, supabaseUrl } from './supabase-config';

export const supabase =
  supabaseUrl && supabaseKey && typeof window !== 'undefined'
    ? createClient(supabaseUrl, supabaseKey, {
        // Email links (confirmation, password reset) land on the site with the
        // session in the URL; supabase-js reads it and removes it from the URL.
        auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true },
      })
    : null;
