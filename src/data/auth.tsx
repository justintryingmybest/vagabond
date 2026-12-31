/**
 * Who is signed in. With Supabase configured, people sign in with email and
 * password. Anyone who isn't signed in is a visitor trying the app with
 * sample trips (demo mode); what they make is kept on their device and moves
 * into their account when they sign in. Without Supabase settings the app is
 * always in demo mode.
 */
import type { Session } from '@supabase/supabase-js';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { deleteAllMyPhotos } from '@/lib/photo-upload';
import { clearOffline } from '@/lib/offline-trip';
import { dropAppOffline } from '@/lib/offline-shell';
import { supabase } from '@/lib/supabase';
import { siteUrl } from '@/lib/supabase-config';

/** Keep in sync with Supabase: Authentication > Sign In / Providers > Email > Minimum password length. */
export const MIN_PASSWORD = 10;

type Auth = {
  /** Supabase settings are present in this build. */
  cloudAvailable: boolean;
  session: Session | null;
  /** Still restoring a saved session. */
  loading: boolean;
  /** Not signed in: trying the app with sample trips. */
  demo: boolean;
  /** `captchaToken` comes from the Turnstile bot check when it's turned on. */
  signIn: (email: string, password: string, captchaToken?: string | null) => Promise<string | null>;
  /** Returns an error message, or null. `needsConfirmation` when an email must be clicked first. */
  signUp: (
    email: string,
    password: string,
    name: string,
    handle: string,
    captchaToken?: string | null,
  ) => Promise<{ error: string | null; needsConfirmation: boolean }>;
  signOut: () => Promise<void>;
  /** Email a password reset link. Returns an error message, or null. */
  sendPasswordReset: (email: string, captchaToken?: string | null) => Promise<string | null>;
  /** Set a new password for the signed-in user (after a reset link). */
  updatePassword: (password: string) => Promise<string | null>;
  /** Opened the site from a password reset link. */
  recovering: boolean;
  /** Permanently delete the account, its profile and the trips it created. */
  deleteAccount: () => Promise<string | null>;
};

const Ctx = createContext<Auth | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(!!supabase);
  const [recovering, setRecovering] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((event, s) => {
      setSession(s);
      if (event === 'PASSWORD_RECOVERY') setRecovering(true);
      // Signed out here or in another tab: trips kept for offline use go too.
      if (event === 'SIGNED_OUT') clearOffline();
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo<Auth>(
    () => ({
      cloudAvailable: !!supabase,
      session,
      loading,
      recovering,
      demo: !supabase || !session,
      signIn: async (email, password, captchaToken) => {
        if (!supabase) return 'Sign-in is not set up yet.';
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
          options: { captchaToken: captchaToken ?? undefined },
        });
        return error ? friendly(error.message) : null;
      },
      signUp: async (email, password, name, handle, captchaToken) => {
        if (!supabase) return { error: 'Sign-in is not set up yet.', needsConfirmation: false };
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: { name: name.trim(), handle: handle.trim().toLowerCase() },
            emailRedirectTo: siteUrl,
            captchaToken: captchaToken ?? undefined,
          },
        });
        if (error) return { error: friendly(error.message), needsConfirmation: false };
        return { error: null, needsConfirmation: !data.session };
      },
      signOut: async () => {
        // Trips kept on this device for offline use go with the session.
        clearOffline();
        void dropAppOffline();
        await supabase?.auth.signOut();
      },
      sendPasswordReset: async (email, captchaToken) => {
        if (!supabase) return 'Sign-in is not set up yet.';
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${siteUrl}/reset-password`,
          captchaToken: captchaToken ?? undefined,
        });
        return error ? friendly(error.message) : null;
      },
      updatePassword: async (password) => {
        if (!supabase) return 'Sign-in is not set up yet.';
        if (password.length < MIN_PASSWORD) return `Use a password of at least ${MIN_PASSWORD} characters.`;
        const { error } = await supabase.auth.updateUser({ password });
        if (!error) setRecovering(false);
        return error ? friendly(error.message) : null;
      },
      deleteAccount: async () => {
        if (!supabase) return 'Sign-in is not set up yet.';
        // Their uploaded photos go first, while they're still signed in to delete them.
        await deleteAllMyPhotos().catch(() => undefined);
        const { error } = await supabase.rpc('delete_my_account');
        if (error) return error.message;
        // The account is gone; clear the saved session on this device too.
        clearOffline();
        await supabase.auth.signOut({ scope: 'local' });
        return null;
      },
    }),
    [session, loading, recovering],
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
  if (/password should be at least/i.test(msg)) return `Use a password of at least ${MIN_PASSWORD} characters.`;
  if (/password should contain/i.test(msg)) return 'Use a mix of letters and numbers in your password.';
  if (/rate limit|too many/i.test(msg)) return 'Too many attempts. Wait a few minutes and try again.';
  if (/captcha/i.test(msg)) return 'The bot check didn’t go through. Try it again.';
  if (/email not confirmed/i.test(msg)) return 'Confirm your email first, using the link we sent.';
  return msg;
}
