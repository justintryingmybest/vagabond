/**
 * Who is signed in. With Supabase configured, people sign in with email and
 * password; anyone can also look around in demo mode with sample trips.
 * Without Supabase settings the app is always in demo mode.
 */
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { supabase } from '@/lib/supabase';

type Auth = {
  /** Supabase settings are present in this build. */
  cloudAvailable: boolean;
  session: Session | null;
  /** Still restoring a saved session. */
  loading: boolean;
  /** Browsing sample trips without an account. */
  demo: boolean;
  setDemo: (on: boolean) => void;
  signIn: (email: string, password: string) => Promise<string | null>;
  /** Returns an error message, or null. `needsConfirmation` when an email must be clicked first. */
  signUp: (
    email: string,
    password: string,
    name: string,
    handle: string,
  ) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
};

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);
  const [demo, setDemo] = useState(!supabase);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<Auth>(
    () => ({
      cloudAvailable: !!supabase,
      session,
      loading,
      demo: demo || !supabase,
      setDemo: (on) => setDemo(on || !supabase),
      signIn: async (email, password) => {
        if (!supabase) return 'Sign-in is not set up yet.';
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (!error) setDemo(false);
        return error ? friendly(error.message) : null;
      },
      signUp: async (email, password, name, handle) => {
        if (!supabase) return { error: 'Sign-in is not set up yet.', needsConfirmation: false };
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { data: { name: name.trim(), handle: handle.trim().toLowerCase() } },
        });
        if (error) return { error: friendly(error.message), needsConfirmation: false };
        setDemo(false);
        return { error: null, needsConfirmation: !data.session };
      },
      signOut: async () => {
        await supabase?.auth.signOut();
        setDemo(!supabase);
      },
    }),
    [session, loading, demo],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth(): Auth {
  const v = useContext(Ctx);
  if (!v) throw new Error('useAuth must be used inside AuthProvider');
  return v;
}

function friendly(msg: string): string {
  if (/invalid login credentials/i.test(msg)) return 'That email and password don’t match.';
  if (/already registered/i.test(msg)) return 'That email already has an account. Try signing in.';
  if (/password should be at least/i.test(msg)) return 'Use a password of at least 6 characters.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first, using the link we sent.';
  return msg;
}
