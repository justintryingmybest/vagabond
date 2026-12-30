/** Supabase client for the website. Sessions are kept in the browser's localStorage. */
import { createClient } from '@supabase/supabase-js';

import { supabaseKey, supabaseUrl } from './supabase-config';

export const supabase =
  supabaseUrl && supabaseKey && typeof window !== 'undefined'
    ? createClient(supabaseUrl, supabaseKey, {
        auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: false },
      })
    : null;
