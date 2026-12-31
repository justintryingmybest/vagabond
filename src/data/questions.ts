/**
 * Loads a trip's questions and sends new ones, answers, removals and reports.
 * Everything goes through the database functions in migration 0011, which
 * check who's asking and the limits; nothing here is trusted by the server.
 */
import { useCallback, useEffect, useState } from 'react';

import { canHaveQuestions, cleanText, ANSWER_MAX, QUESTION_MAX, readQuestions, type QuestionsState } from '@/lib/questions';
import { supabase } from '@/lib/supabase';

import { useAuth } from './auth';

export type TripQuestions =
  /** No accounts in this build, or this trip can't take questions. */
  | { state: 'off' }
  | { state: 'loading' }
  | ({
      state: 'ready';
      signedIn: boolean;
      ask: (body: string) => Promise<string | null>;
      answer: (id: string, text: string) => Promise<string | null>;
      remove: (id: string) => Promise<string | null>;
      report: (id: string, reason: string) => Promise<string | null>;
    } & QuestionsState);

/** Database messages are short and written for people; anything else gets a plain fallback. */
function message(e: { message?: string } | null): string | null {
  if (!e) return null;
  const m = typeof e.message === 'string' ? e.message : '';
  if (/^[a-z][\w ,;'’.-]{3,120}$/i.test(m) && !/permission|function|relation|column|jwt/i.test(m)) {
    return m[0].toUpperCase() + m.slice(1) + (m.endsWith('.') ? '' : '.');
  }
  return 'Something went wrong. Try again in a moment.';
}

export function useTripQuestions(tripId: string | undefined): TripQuestions {
  const auth = useAuth();
  const userId = auth.session?.user.id;
  const db = supabase;
  const usable = !!db && !!tripId && canHaveQuestions(tripId);
  // Kept with the trip and person it was loaded for, so a stale list never shows.
  const key = `${tripId ?? ''}|${userId ?? ''}`;
  const [loaded, setLoaded] = useState<{ key: string; data: QuestionsState | null; failed: boolean } | null>(null);

  const load = useCallback(async () => {
    if (!db || !tripId) return;
    const { data: res, error } = await db.rpc('trip_questions', { trip: tripId });
    // Not applied to this database yet, or offline: leave the section out.
    setLoaded({ key, data: error ? null : readQuestions(res), failed: !!error });
  }, [db, tripId, key]);

  useEffect(() => {
    if (!usable || !db || !tripId) return;
    let cancelled = false;
    (async () => {
      const { data: res, error } = await db.rpc('trip_questions', { trip: tripId });
      if (!cancelled) setLoaded({ key, data: error ? null : readQuestions(res), failed: !!error });
    })();
    return () => {
      cancelled = true;
    };
  }, [usable, db, tripId, key]);

  const current = loaded?.key === key ? loaded : null;
  const failed = !!current?.failed;
  const data = current?.data ?? null;

  if (!usable || failed) return { state: 'off' };
  if (!data) return { state: 'loading' };
  if (!data.open) return { state: 'off' };

  const run = async (call: () => PromiseLike<{ error: { message?: string } | null }>) => {
    const { error } = await call();
    const msg = message(error);
    await load();
    return msg;
  };

  return {
    state: 'ready',
    signedIn: !!userId,
    ...data,
    ask: (body) => run(() => db!.rpc('ask_question', { trip: tripId, body: cleanText(body, QUESTION_MAX) })),
    answer: (id, text) => run(() => db!.rpc('answer_question', { question: id, answer: cleanText(text, ANSWER_MAX) })),
    remove: (id) => run(() => db!.rpc('remove_question', { question: id })),
    report: (id, reason) => run(() => db!.rpc('report_question', { question: id, reason: reason.slice(0, 200) })),
  };
}
