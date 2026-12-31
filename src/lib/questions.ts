/**
 * Questions on a trip: people ask the traveler something before they fork,
 * and the traveler's answer shows under it for everyone. The database
 * (migration 0011) has the final say on every rule here; these mirror it so
 * the app can explain a problem before sending.
 */
import { editedAgo } from './draft.ts';

export const QUESTION_MIN = 3;
export const QUESTION_MAX = 500;
export const ANSWER_MAX = 1000;
/** Unanswered questions one person can have on a trip at once. */
export const OPEN_PER_TRIP = 3;

export type TripQuestion = {
  id: string;
  body: string;
  answer?: string;
  answeredAt?: string;
  createdAt: string;
  /** The asker's name. Nothing else about them is shown. */
  asker: string;
  /** You asked it. */
  mine: boolean;
};

export type QuestionsState = {
  /** The trip takes questions. */
  open: boolean;
  /** You're the traveler who answers them. */
  answerer: boolean;
  questions: TripQuestion[];
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EXAMPLE = /^t-[a-z0-9-]{1,40}$/;

/** Trips that can take questions: account trips, and built-in examples an account answers for. */
export const canHaveQuestions = (tripId: string) => UUID.test(tripId) || EXAMPLE.test(tripId);

// Same characters the database removes: control, zero-width and direction marks.
const INVISIBLE = /[\u0001-\u001f\u007f-\u009f\u200b-\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g;

/** One paragraph of plain text, at most `max` characters. */
export function cleanText(t: string, max: number): string {
  return t.replace(INVISIBLE, ' ').replace(/\s+/g, ' ').trim().slice(0, max).trim();
}

const LINK = /(https?:|www\.|[a-z0-9-]+\.(com|net|org|io|co|ru|xyz|top|info|biz|link|app|ly|me|gg)\b)/i;

/** Why a question can't be sent yet, or null when it can. */
export function questionProblem(raw: string): string | null {
  const t = cleanText(raw, QUESTION_MAX + 1);
  if (t.length < QUESTION_MIN) return 'Write a question first.';
  if (t.length > QUESTION_MAX) return `Keep it under ${QUESTION_MAX} characters.`;
  if (LINK.test(t)) return 'Questions can’t contain links.';
  return null;
}

/** How many of your questions on this trip are still waiting for an answer. */
export const openMine = (qs: TripQuestion[]) => qs.filter((q) => q.mine && !q.answer).length;

type Row = {
  id?: unknown;
  body?: unknown;
  answer?: unknown;
  answered_at?: unknown;
  created_at?: unknown;
  asker?: unknown;
  mine?: unknown;
};

const str = (v: unknown) => (typeof v === 'string' ? v : undefined);

/** What trip_questions() returned, checked field by field. Anything unexpected is dropped. */
export function readQuestions(data: unknown): QuestionsState {
  const d = (data && typeof data === 'object' ? data : {}) as { open?: unknown; answerer?: unknown; questions?: unknown };
  const rows = Array.isArray(d.questions) ? (d.questions as Row[]) : [];
  const questions: TripQuestion[] = [];
  for (const r of rows.slice(0, 100)) {
    const id = str(r?.id);
    const body = str(r?.body);
    const createdAt = str(r?.created_at);
    if (!id || !UUID.test(id) || !body || !createdAt) continue;
    const answer = str(r.answer);
    questions.push({
      id,
      body: body.slice(0, QUESTION_MAX),
      answer: answer ? answer.slice(0, ANSWER_MAX) : undefined,
      answeredAt: answer ? str(r.answered_at) : undefined,
      createdAt,
      asker: (str(r.asker) ?? 'A traveler').slice(0, 60) || 'A traveler',
      mine: r.mine === true,
    });
  }
  return { open: d.open === true, answerer: d.answerer === true, questions };
}

/**
 * The order on the page: for the traveler, ones waiting for an answer come
 * first (oldest first, so nobody waits longest); for everyone else, answered
 * ones first, newest first, since those are what help decide.
 */
export function sortQuestions(qs: TripQuestion[], answerer: boolean): TripQuestion[] {
  const t = (q: TripQuestion) => Date.parse(q.answeredAt ?? q.createdAt) || 0;
  return [...qs].sort((a, b) => {
    if (!!a.answer !== !!b.answer) return answerer ? (a.answer ? 1 : -1) : a.answer ? -1 : 1;
    if (answerer && !a.answer) return (Date.parse(a.createdAt) || 0) - (Date.parse(b.createdAt) || 0);
    return t(b) - t(a);
  });
}

/** "asked 3 days ago" */
export const askedAgo = (q: TripQuestion, now?: Date) => `asked ${editedAgo(q.createdAt, now) ?? ''}`.trim();

/** First name for "Ask Justin": the part before the first space. */
export const firstName = (name: string) => name.trim().split(/\s+/)[0] || 'the traveler';
