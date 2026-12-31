/**
 * Reads an itinerary someone made elsewhere (a notes app, an email from a
 * travel agent, a spreadsheet, a calendar file) into days and stops. No AI:
 * plain rules for day headings, times, flights and the kind of stop, so it
 * works offline, costs nothing and can't be talked into anything.
 *
 * The text is untrusted. It is cut to a size limit, control characters are
 * dropped, and everything comes out as plain strings the traveler reviews
 * before a trip is made (src/app/import.tsx). Nothing is ever run or opened.
 */
import type { LatLng, StopKind } from './types.ts';

export const IMPORT_TEXT_MAX = 30_000;
export const IMPORT_STOPS_MAX = 200;
export const IMPORT_DAYS_MAX = 60;
const TITLE_MAX = 120;
const NOTE_MAX = 280;

/** A date as written: the year may be missing ("June 3"). */
export type LooseDate = { y?: number; m: number; d: number };

export type RawStop = {
  title: string;
  kind: StopKind;
  /** Local "HH:MM". */
  time?: string;
  notes?: string;
  flight?: { from: string; to: string; number?: string };
  /** A position given in the source itself (a calendar event's GEO). */
  where?: LatLng;
  /** A place name given in the source (a calendar event's LOCATION). */
  whereText?: string;
};

export type RawDay = {
  date?: LooseDate;
  /** "Day 3", when the text numbers days instead of dating them. */
  number?: number;
  title?: string;
  stops: RawStop[];
};

export type ParsedItinerary = {
  title?: string;
  days: RawDay[];
  /** A year written anywhere in the text ("Croatia 2024"), for dates written without one. */
  year?: number;
  /** Lines or events left out because of the limits. */
  dropped: number;
};

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const MONTH_RE = '(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\.?';
const WEEKDAY_RE = '(?:(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day|nesday|sday|urday)?\\.?,?\\s+)?';

/** Removes control characters and trims to the limit. */
export function cleanInput(text: string, max = IMPORT_TEXT_MAX): string {
  return String(text ?? '')
    .slice(0, max)
    .replace(/\r\n?/g, '\n')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]/g, '');
}

const oneLine = (s: string, max = TITLE_MAX) => s.replace(/\s+/g, ' ').trim().slice(0, max);

/** True when the text looks like a calendar file. */
export const isCalendar = (text: string) => /BEGIN:VCALENDAR/i.test(text.slice(0, 2000));

/** Reads pasted text or a calendar file. */
export function parseImport(text: string): ParsedItinerary {
  const clean = cleanInput(text);
  return isCalendar(clean) ? parseCalendar(clean) : parseItinerary(clean);
}

// ---- Dates and times ----

const monthOf = (s: string) => MONTHS.indexOf(s.slice(0, 3).toLowerCase()) + 1;
const validDay = (m: number, d: number) => m >= 1 && m <= 12 && d >= 1 && d <= 31;
const fullYear = (y: string) => (y.length === 2 ? 2000 + Number(y) : Number(y));

/**
 * A date at the very start of `s`, and the rest of the line.
 * Knows 2024-06-03, June 3 (2024), 3 June (2024), Mon, June 3, 6/3/2024
 * (month first) and 3.6.2024 (day first).
 */
export function leadingDate(s: string): { date: LooseDate; rest: string } | null {
  const t = s.trim();
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})\b(.*)$/.exec(t);
  if (m && validDay(+m[2], +m[3])) return { date: { y: +m[1], m: +m[2], d: +m[3] }, rest: m[4] };
  m = new RegExp(`^${WEEKDAY_RE}${MONTH_RE}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b(?:,?\\s+(\\d{4}))?(.*)$`, 'i').exec(t);
  if (m && validDay(monthOf(m[1]), +m[2])) return { date: { y: m[3] ? +m[3] : undefined, m: monthOf(m[1]), d: +m[2] }, rest: m[4] };
  m = new RegExp(`^${WEEKDAY_RE}(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}(?:,?\\s+(\\d{4}))?(.*)$`, 'i').exec(t);
  if (m && validDay(monthOf(m[2]), +m[1])) return { date: { y: m[3] ? +m[3] : undefined, m: monthOf(m[2]), d: +m[1] }, rest: m[4] };
  m = new RegExp(`^${WEEKDAY_RE}(\\d{1,2})/(\\d{1,2})(?:/(\\d{2}|\\d{4}))?\\b(.*)$`, 'i').exec(t);
  if (m && validDay(+m[1], +m[2])) return { date: { y: m[3] ? fullYear(m[3]) : undefined, m: +m[1], d: +m[2] }, rest: m[4] };
  m = new RegExp(`^${WEEKDAY_RE}(\\d{1,2})\\.(\\d{1,2})\\.(\\d{2}|\\d{4})?(?![\\d:])(.*)$`, 'i').exec(t);
  if (m && validDay(+m[2], +m[1])) return { date: { y: m[3] ? fullYear(m[3]) : undefined, m: +m[2], d: +m[1] }, rest: m[4] };
  return null;
}

/** A time at the start of `s` ("9:30", "9am", "14h30", "9:00 - 11:00"), as "HH:MM", and the rest. */
export function leadingTime(s: string): { time: string; rest: string } | null {
  const m = /^(?:at\s+|~\s*)?(\d{1,2})(?:[:h.](\d{2}))?\s*(a\.?m\.?|p\.?m\.?)?(?=[\s\-–—:,|)]|$)(?:\s*[-–—to]+\s*\d{1,2}(?:[:h.]\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?)?(.*)$/i.exec(
    s.trim(),
  );
  if (!m) return null;
  let h = Number(m[1]);
  const min = m[2] ? Number(m[2]) : 0;
  const ampm = m[3]?.toLowerCase().replace(/\./g, '');
  // A bare number with no minutes and no am/pm is not a time ("3 museums").
  if (!m[2] && !ampm) return null;
  if (ampm === 'pm' && h < 12) h += 12;
  if (ampm === 'am' && h === 12) h = 0;
  if (h > 23 || min > 59) return null;
  return { time: `${String(h).padStart(2, '0')}:${String(min).padStart(2, '0')}`, rest: m[4] };
}

/** A time at the end of `s` ("Ferry to Hvar 8:00", "Dinner at 7pm"), and the rest. */
export function trailingTime(s: string): { time: string; rest: string } | null {
  const m = /^(.*?)[\s,(@-]+(?:at\s+)?(\d{1,2}(?::\d{2})?\s*(?:a\.?m\.?|p\.?m\.?)?|\d{1,2}:\d{2})\)?$/i.exec(s.trim());
  if (!m || !m[1].trim()) return null;
  const t = leadingTime(m[2]);
  return t ? { time: t.time, rest: m[1].replace(/\s+at$/i, '') } : null;
}

/** Turns a loose date into YYYY-MM-DD, guessing a missing year as the latest one not after `today` (past trips). */
export function resolveDate(d: LooseDate, yearHint: number | undefined, today: string): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  if (d.y) return `${d.y}-${pad(d.m)}-${pad(d.d)}`;
  if (yearHint) return `${yearHint}-${pad(d.m)}-${pad(d.d)}`;
  const y = Number(today.slice(0, 4));
  const candidate = `${y}-${pad(d.m)}-${pad(d.d)}`;
  return candidate <= today ? candidate : `${y - 1}-${pad(d.m)}-${pad(d.d)}`;
}

// ---- What kind of stop ----

const KIND_WORDS: [StopKind, RegExp][] = [
  ['flight', /\b(flight|fly|flying|depart(?:ure)?s?|land(?:ing)?|airport)\b|✈/i],
  ['lodging', /\b(hotel|hostel|airbnb|check[\s-]?in|check[\s-]?out|stay(?:ing)? at|resort|guesthouse|apartment|b&b|inn|lodge|villa)\b/i],
  ['food', /\b(breakfast|brunch|lunch|dinner|restaurant|café|cafe|coffee|bakery|tapas|drinks|cocktails?|bar|pub|wine|tasting|food|eat|market|pizza|gelato|konoba|trattoria|bistro|brewery)\b/i],
  ['transit', /\b(train|bus|ferry|catamaran|drive|driving|taxi|uber|transfer|shuttle|metro|subway|rental car|pick[\s-]?up car|car hire)\b/i],
  ['excursion', /\b(tour|excursion|day trip|cruise|boat trip|kayak(?:ing)?|snorkel(?:ing)?|dive|diving|rafting|safari|class|workshop|guided)\b/i],
];

export function guessKind(text: string): StopKind {
  for (const [kind, re] of KIND_WORDS) if (re.test(text)) return kind;
  return 'place';
}

/** "UA 123 EWR → BEG", "EWR-BEG", "Fly SFO to LHR". */
export function guessFlight(text: string): RawStop['flight'] | undefined {
  const pair = /\b([A-Z]{3})\s*(?:→|->|–|—|-|to|>)\s*([A-Z]{3})\b/.exec(text);
  if (!pair || pair[1] === pair[2]) return undefined;
  const num = /\b([A-Z0-9]{2})\s?(\d{1,4})\b/.exec(text.replace(pair[0], ''));
  return { from: pair[1], to: pair[2], ...(num && /[A-Z]/.test(num[1]) ? { number: `${num[1]}${num[2]}` } : {}) };
}

// ---- Plain text ----

const BULLET = /^(?:[-*•·◦▪–—>]+|\d{1,2}[.)]|\[[ xX]?\]|[a-z][.)])\s+/;
const HEADING = /^#{1,6}\s+/;
const DAY_NUM = /^(?:day|dan|tag|día|dia|jour|giorno)\s*(\d{1,2})\b\s*(?:[:.\-–—|)]\s*)?(.*)$/i;

/**
 * Reads free text: day headings ("Day 2: Split", "Tuesday, June 4", "6/4"),
 * then one stop per line, optionally starting with a time. Indented lines
 * under a stop, or lines starting "Note:", become its notes.
 */
export function parseItinerary(text: string): ParsedItinerary {
  const lines = cleanInput(text).split('\n');
  const days: RawDay[] = [];
  let title: string | undefined;
  let dropped = 0;
  let stops = 0;
  let last: { stop: RawStop; indent: number } | null = null;
  const current = (): RawDay => {
    if (!days.length) days.push({ stops: [] });
    return days[days.length - 1];
  };
  const newDay = (d: RawDay) => {
    if (days.length >= IMPORT_DAYS_MAX) {
      dropped++;
      return;
    }
    // A heading right after an empty undated heading just names that day.
    const prev = days[days.length - 1];
    if (prev && !prev.stops.length && !prev.date && prev.number === undefined && !d.title) {
      days[days.length - 1] = { ...d, title: prev.title };
    } else days.push(d);
    last = null;
  };

  for (const rawLine of lines) {
    if (!rawLine.trim()) continue;
    const indent = rawLine.match(/^\s*/)?.[0].replace(/\t/g, '    ').length ?? 0;
    const isHeading = HEADING.test(rawLine.trim());
    let line = rawLine.trim().replace(HEADING, '').replace(/\*\*|__/g, '').trim();
    const bulleted = BULLET.test(line);
    line = line.replace(BULLET, '').trim();
    if (!line) continue;

    // Notes under the last stop.
    const noteMatch = /^(?:notes?|tip|tips)\s*[:\-–]\s*(.+)$/i.exec(line);
    if (last && (noteMatch || (indent > last.indent && !leadingTime(line) && !leadingDate(line) && !DAY_NUM.test(line)))) {
      const add = noteMatch ? noteMatch[1] : line;
      last.stop.notes = oneLine(last.stop.notes ? `${last.stop.notes} ${add}` : add, NOTE_MAX);
      continue;
    }

    const dayNum = DAY_NUM.exec(line);
    if (dayNum) {
      // "Day 2 - June 4: Split" carries both.
      const dated = leadingDate(dayNum[2]);
      const t = oneLine(trimSep(dated ? dated.rest : dayNum[2]));
      newDay({ number: Number(dayNum[1]), ...(dated ? { date: dated.date } : {}), ...(t ? { title: t } : {}), stops: [] });
      continue;
    }

    const dated = leadingDate(line);
    if (dated) {
      const rest = trimSep(dated.rest);
      const timed = leadingTime(rest);
      // "June 4 – 19:00 Dinner at Konoba" is a stop on that day; "June 4 – Split" names the day.
      const isStop = !!timed || (rest.length > 0 && guessKind(rest) !== 'place' && !isHeading);
      const sameAsCurrent = days.length && sameDate(current().date, dated.date);
      if (!sameAsCurrent) newDay({ date: dated.date, ...(!isStop && rest ? { title: oneLine(rest) } : {}), stops: [] });
      if (!isStop) continue;
      line = rest;
    } else if (isHeading || (!bulleted && /^[^:]{2,60}:$/.test(line))) {
      // "# Croatia trip" first is the trip's title; later headings start a day.
      const t = oneLine(line.replace(/:$/, ''));
      if (!title && !days.length && stops === 0) title = t;
      else newDay({ title: t, stops: [] });
      continue;
    } else if (!title && !days.length && stops === 0 && !bulleted && !leadingTime(line) && guessKind(line) === 'place' && line.length <= 60) {
      title = oneLine(line);
      continue;
    }

    if (stops >= IMPORT_STOPS_MAX) {
      dropped++;
      continue;
    }
    const timed = leadingTime(line) ?? trailingTime(line);
    const body = oneLine(trimSep(timed ? timed.rest : line));
    if (!body) continue;
    const flight = guessFlight(body);
    const stop: RawStop = {
      title: body,
      kind: flight ? 'flight' : guessKind(body),
      ...(timed ? { time: timed.time } : {}),
      ...(flight ? { flight } : {}),
    };
    current().stops.push(stop);
    stops++;
    last = { stop, indent };
  }
  const year = days.find((d) => d.date?.y)?.date?.y ?? yearIn(text);
  return {
    ...(title ? { title } : {}),
    days: days.filter((d) => d.stops.length || d.title || d.date || d.number !== undefined),
    ...(year ? { year } : {}),
    dropped,
  };
}

function yearIn(text: string): number | undefined {
  const m = /\b(199\d|20\d\d)\b/.exec(text);
  return m ? Number(m[1]) : undefined;
}

const trimSep = (s: string) => s.replace(/^[\s:.,\-–—|)]+/, '').replace(/[\s:,\-–—|]+$/, '');
const sameDate = (a?: LooseDate, b?: LooseDate) => !!a && !!b && a.m === b.m && a.d === b.d && (a.y ?? b.y) === (b.y ?? a.y);

// ---- Calendar files (.ics) ----

/**
 * Reads the events of a calendar file (from Google Calendar, Apple
 * Calendar, TripIt, an airline). Each event becomes a stop on its start
 * day, with its time and, when given, its place name or position.
 */
export function parseCalendar(text: string): ParsedItinerary {
  // Unfold continuation lines (RFC 5545: a line starting with a space continues the last one).
  const lines = cleanInput(text).replace(/\n[ \t]/g, '').split('\n');
  type Ev = { start?: string; summary?: string; location?: string; geo?: LatLng; description?: string };
  const events: Ev[] = [];
  let ev: Ev | null = null;
  let title: string | undefined;
  let dropped = 0;
  for (const line of lines) {
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const head = line.slice(0, idx).toUpperCase();
    const value = unescapeIcs(line.slice(idx + 1));
    const name = head.split(';')[0];
    if (name === 'BEGIN' && value.toUpperCase() === 'VEVENT') ev = {};
    else if (name === 'END' && value.toUpperCase() === 'VEVENT') {
      if (ev?.start && ev.summary) {
        if (events.length < IMPORT_STOPS_MAX) events.push(ev);
        else dropped++;
      }
      ev = null;
    } else if (!ev && name === 'X-WR-CALNAME') title = oneLine(value);
    else if (ev) {
      if (name === 'DTSTART') ev.start = value.trim();
      else if (name === 'SUMMARY') ev.summary = value;
      else if (name === 'LOCATION') ev.location = value;
      else if (name === 'DESCRIPTION') ev.description = value;
      else if (name === 'GEO') {
        const [lat, lng] = value.split(/[;,]/).map(Number);
        if (Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180) ev.geo = { lat, lng };
      }
    }
  }
  const parsed = events
    .map((e) => {
      // 20240603, 20240603T140000, 20240603T140000Z (UTC: we keep the clock time as written).
      const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?/.exec(e.start!);
      return m ? { e, date: `${m[1]}-${m[2]}-${m[3]}`, time: m[4] ? `${m[4]}:${m[5]}` : undefined } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x)
    .sort((a, b) => (a.date + (a.time ?? '')).localeCompare(b.date + (b.time ?? '')));
  const days: RawDay[] = [];
  for (const { e, date, time } of parsed) {
    const [y, m, d] = date.split('-').map(Number);
    let day = days.find((x) => x.date && x.date.y === y && x.date.m === m && x.date.d === d);
    if (!day) {
      if (days.length >= IMPORT_DAYS_MAX) {
        dropped++;
        continue;
      }
      day = { date: { y, m, d }, stops: [] };
      days.push(day);
    }
    const summary = oneLine(e.summary!);
    const flight = guessFlight(summary);
    const notes = e.description ? oneLine(e.description, NOTE_MAX) : undefined;
    day.stops.push({
      title: summary,
      kind: flight ? 'flight' : guessKind(`${summary} ${e.location ?? ''}`),
      ...(time ? { time } : {}),
      ...(flight ? { flight } : {}),
      ...(e.geo ? { where: e.geo } : {}),
      ...(e.location ? { whereText: oneLine(e.location) } : {}),
      ...(notes ? { notes } : {}),
    });
  }
  return { ...(title ? { title } : {}), days, dropped };
}

const unescapeIcs = (s: string) => s.replace(/\\n/gi, ' ').replace(/\\([,;\\])/g, '$1');
