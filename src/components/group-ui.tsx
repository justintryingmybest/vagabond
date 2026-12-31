/**
 * Pieces for planning a trip together: the answers form a friend fills in,
 * the calendars (pick your free days, see everyone's), the list of who's
 * coming, why a stop is in the plan, and suggestions the group votes on.
 */
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AirportField } from '@/components/airport-field';
import { BudgetScale } from '@/components/budget-scale';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill } from '@/components/ui';
import { Brand, FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { BUDGET_NAME, budgetRange, budgetSign, DEFAULT_BUDGET, type Budget } from '@/lib/budget';
import { addMonths, longDate, monthGrid, monthOf, monthTitle, rangeLabel } from '@/lib/calendar';
import { findAirport } from '@/lib/flights';
import {
  AVOID_MAX,
  cleanAnswers,
  MUST_DO_MAX,
  PACE_NAME,
  PACES,
  type DateWindow,
  type GroupPerson,
  type Pace,
  type PlanAnswers,
  type Reason,
  type Suggestion,
} from '@/lib/group';
import type { Interest, MemberRole } from '@/lib/types';

const INTERESTS: Interest[] = ['culinary', 'nightlife', 'history', 'outdoors', 'museums', 'art', 'shopping', 'relaxation'];
const INTEREST_LABEL: Record<Interest, string> = {
  culinary: 'Food',
  nightlife: 'Nightlife',
  history: 'History',
  outdoors: 'Outdoors',
  museums: 'Museums',
  art: 'Art',
  shopping: 'Shopping',
  relaxation: 'Downtime',
};
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const todayIso = () => new Date().toISOString().slice(0, 10);

// People --------------------------------------------------------------------------

const AVATAR_COLORS = [Brand.coral, Brand.lagoon, '#7B61FF', '#E6A23C', Brand.pink, '#3D7FE0'];

export function Avatar({ name, index, size = 34 }: { name: string; index: number; size?: number }) {
  return (
    <View
      style={[
        styles.avatar,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: AVATAR_COLORS[index % AVATAR_COLORS.length] },
      ]}>
      <ThemedText style={[styles.avatarText, { fontSize: size * 0.42 }]}>{(name.trim()[0] ?? '?').toUpperCase()}</ThemedText>
    </View>
  );
}

export function AvatarStack({ names, size = 24 }: { names: string[]; size?: number }) {
  const theme = useTheme();
  return (
    <View style={styles.stack}>
      {names.slice(0, 6).map((n, i) => (
        <View key={`${n}-${i}`} style={[styles.stackItem, { borderColor: theme.backgroundElement, marginLeft: i ? -size * 0.25 : 0 }]}>
          <Avatar name={n} index={i} size={size} />
        </View>
      ))}
    </View>
  );
}

/** "Can edit" or "Suggest", for the organizer to switch. */
function RoleSwitch({ role, onChange }: { role: MemberRole; onChange: (r: 'editor' | 'viewer') => void }) {
  const theme = useTheme();
  return (
    <View style={[styles.seg, { backgroundColor: theme.background, borderColor: theme.border }]}>
      {(['editor', 'viewer'] as const).map((r) => {
        const on = role === r;
        return (
          <Pressable
            key={r}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            onPress={() => !on && onChange(r)}
            style={[styles.segItem, on && { backgroundColor: theme.backgroundElement }]}>
            <ThemedText type="small" style={[styles.segText, { color: on ? theme.text : theme.textSecondary }]}>
              {r === 'editor' ? 'Can edit' : 'Suggest'}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export function PeopleList({
  members,
  people,
  name,
  me,
  canSetRoles,
  onRole,
}: {
  members: { userId: string; role: MemberRole }[];
  people: GroupPerson[];
  name: (id: string) => string;
  me: string;
  canSetRoles: boolean;
  onRole: (userId: string, role: 'editor' | 'viewer') => void;
}) {
  const theme = useTheme();
  return (
    <Card style={styles.people}>
      {members.map((m, i) => {
        const p = people.find((x) => x.userId === m.userId);
        const answered = !!p?.answered;
        const status =
          m.role === 'owner'
            ? `Organizer${answered ? ' · dates added' : ''}`
            : answered
              ? `${m.role === 'viewer' ? 'Suggests' : 'Can edit'} · dates added`
              : 'Hasn’t added dates yet';
        return (
          <View key={m.userId} style={[styles.person, i > 0 && { borderTopColor: theme.border, borderTopWidth: StyleSheet.hairlineWidth }]}>
            <Avatar name={name(m.userId)} index={i} />
            <View style={styles.flex}>
              <ThemedText type="smallBold">{name(m.userId)}</ThemedText>
              <ThemedText type="small" themeColor="textSecondary">
                {status}
              </ThemedText>
            </View>
            {canSetRoles && m.role !== 'owner' && m.userId !== me ? (
              <RoleSwitch role={m.role} onChange={(r) => onRole(m.userId, r)} />
            ) : answered ? (
              <Pill tone="success" label="✓ Ready" />
            ) : (
              <Pill label="Waiting" />
            )}
          </View>
        );
      })}
    </Card>
  );
}

// Calendars ---------------------------------------------------------------------

type CellLook = { bg?: string; fg?: string; ring?: string; bold?: boolean };

function MonthGrid({
  month,
  setMonth,
  look,
  onTap,
  label,
}: {
  month: string;
  setMonth: (m: string) => void;
  look: (date: string) => CellLook;
  onTap?: (date: string) => void;
  label?: (date: string) => string;
}) {
  const theme = useTheme();
  const thisMonth = monthOf(todayIso());
  return (
    <View>
      <View style={styles.calHead}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Previous month"
          disabled={month <= thisMonth}
          onPress={() => setMonth(addMonths(month, -1))}
          hitSlop={10}
          style={{ opacity: month <= thisMonth ? 0.3 : 1 }}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            ‹
          </ThemedText>
        </Pressable>
        <ThemedText type="smallBold">{monthTitle(month)}</ThemedText>
        <Pressable accessibilityRole="button" accessibilityLabel="Next month" onPress={() => setMonth(addMonths(month, 1))} hitSlop={10}>
          <ThemedText type="smallBold" themeColor="textSecondary">
            ›
          </ThemedText>
        </Pressable>
      </View>
      <View style={styles.week}>
        {WEEKDAYS.map((w, i) => (
          <ThemedText key={i} type="small" themeColor="textSecondary" style={styles.weekday}>
            {w}
          </ThemedText>
        ))}
      </View>
      {monthGrid(month).map((week, wi) => (
        <View key={wi} style={styles.week}>
          {week.map((d, di) => {
            if (!d) return <View key={di} style={styles.cell} />;
            const past = d < todayIso();
            const l = look(d);
            return (
              <Pressable
                key={d}
                accessibilityRole={onTap ? 'checkbox' : 'text'}
                accessibilityLabel={label ? label(d) : longDate(d)}
                disabled={!onTap || past}
                onPress={() => onTap?.(d)}
                style={styles.cell}>
                <View
                  style={[
                    styles.day,
                    { backgroundColor: l.bg ?? 'transparent' },
                    l.ring ? { borderColor: l.ring, borderWidth: 2 } : null,
                  ]}>
                  <ThemedText
                    type={l.bold ? 'smallBold' : 'small'}
                    style={{ color: past ? theme.border : (l.fg ?? theme.text) }}>
                    {Number(d.slice(8))}
                  </ThemedText>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
}

/** Tap the days you could go. */
export function FreeDaysPicker({ value, onChange, startMonth }: { value: string[]; onChange: (d: string[]) => void; startMonth?: string }) {
  const theme = useTheme();
  const [month, setMonth] = useState(() => {
    const first = startMonth ?? value[0]?.slice(0, 7) ?? monthOf(todayIso());
    return first < monthOf(todayIso()) ? monthOf(todayIso()) : first;
  });
  const set = new Set(value);
  return (
    <Card style={styles.calCard}>
      <MonthGrid
        month={month}
        setMonth={setMonth}
        look={(d) => (set.has(d) ? { bg: theme.tint, fg: '#fff', bold: true } : {})}
        label={(d) => `${longDate(d)}${set.has(d) ? ', free' : ''}`}
        onTap={(d) => onChange(set.has(d) ? value.filter((x) => x !== d) : [...value, d].sort())}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {value.length ? `${value.length} ${value.length === 1 ? 'day' : 'days'} marked. Tap again to unmark.` : 'Tap every day you could be away.'}
      </ThemedText>
    </Card>
  );
}

const HEAT = ['#F1F0F5', '#E3F6F2', '#B7E9DF', '#6FD2C0', Brand.lagoon];

/** Everyone's free days on one calendar: darker means more people can go. */
export function GroupCalendar({
  people,
  name,
  best,
  startMonth,
}: {
  people: GroupPerson[];
  name: (id: string) => string;
  best?: DateWindow;
  startMonth?: string;
}) {
  const theme = useTheme();
  const answered = people.filter((p) => p.freeDays.length);
  const n = answered.length;
  const counts = new Map<string, string[]>();
  for (const p of answered) for (const d of p.freeDays) counts.set(d, [...(counts.get(d) ?? []), p.userId]);
  const [month, setMonth] = useState(() => {
    const first = best?.start.slice(0, 7) ?? startMonth ?? [...counts.keys()].sort()[0]?.slice(0, 7) ?? monthOf(todayIso());
    return first < monthOf(todayIso()) ? monthOf(todayIso()) : first;
  });
  const [tapped, setTapped] = useState<string | null>(null);
  const level = (c: number) => (c === 0 || n === 0 ? 0 : c === n ? 4 : Math.max(1, Math.min(3, Math.ceil((c / n) * 3))));
  const who = tapped ? (counts.get(tapped) ?? []) : [];
  return (
    <Card style={styles.calCard}>
      <MonthGrid
        month={month}
        setMonth={setMonth}
        look={(d) => {
          const l = level(counts.get(d)?.length ?? 0);
          const inBest = !!best && d >= best.start && d <= best.end;
          return { bg: HEAT[l], fg: l === 4 ? '#fff' : l === 0 ? theme.textSecondary : '#073f37', ring: inBest ? theme.tint : d === tapped ? theme.text : undefined, bold: l >= 3 };
        }}
        label={(d) => `${longDate(d)}: ${counts.get(d)?.length ?? 0} of ${n} free`}
        onTap={(d) => setTapped((t) => (t === d ? null : d))}
      />
      <View style={styles.legend}>
        {n > 1
          ? [1, 2, 3].map((l) => (
              <View key={l} style={styles.legendItem}>
                <View style={[styles.legendBox, { backgroundColor: HEAT[l] }]} />
                <ThemedText type="small" themeColor="textSecondary">
                  {l === 1 ? 'Few' : l === 2 ? 'Some' : 'Most'}
                </ThemedText>
              </View>
            ))
          : null}
        <View style={styles.legendItem}>
          <View style={[styles.legendBox, { backgroundColor: HEAT[4] }]} />
          <ThemedText type="small" themeColor="textSecondary">
            {n > 1 ? `All ${n}` : 'Free'}
          </ThemedText>
        </View>
        <View style={styles.flex} />
        <ThemedText type="small" themeColor="textSecondary">
          Tap a day for names
        </ThemedText>
      </View>
      {tapped ? (
        <ThemedText type="small">
          {longDate(tapped)}:{' '}
          {who.length ? `${who.map(name).join(', ')} ${who.length === 1 ? 'is' : 'are'} free` : 'nobody marked it yet'}
        </ThemedText>
      ) : null}
    </Card>
  );
}

export function WindowCard({
  w,
  total,
  name,
  homes,
  best,
  onUse,
}: {
  w: DateWindow;
  total: number;
  name: (id: string) => string;
  homes?: string;
  best?: boolean;
  onUse?: () => void;
}) {
  const theme = useTheme();
  const all = w.going.length === total;
  const free = w.missing.length === 0;
  return (
    <Card style={best ? { borderColor: theme.tint, backgroundColor: theme.backgroundSelected } : undefined}>
      <View style={styles.rowCenter}>
        <View style={styles.flex}>
          <ThemedText type="smallBold">{rangeLabel(w.start, w.end)}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[
              `${w.days} ${w.days === 1 ? 'day' : 'days'}`,
              all ? 'everyone’s free' : free ? 'everyone who answered is free' : `${w.missing.map(name).join(' and ')} can’t make it`,
              w.waiting.length ? `waiting on ${w.waiting.map(name).join(' and ')}` : null,
              homes,
            ]
              .filter(Boolean)
              .join(' · ')}
          </ThemedText>
        </View>
        <Pill tone={all ? 'success' : 'neutral'} label={all ? (total > 1 ? `All ${total}` : 'Free') : `${w.going.length} of ${total}`} />
      </View>
      {onUse ? <TextLink label={`Use ${rangeLabel(w.start, w.end)}`} onPress={onUse} /> : null}
    </Card>
  );
}

// The answers form ------------------------------------------------------------------

export function AnswersForm({
  initial,
  startMonth,
  submitLabel,
  footnote,
  onSubmit,
}: {
  initial?: PlanAnswers;
  startMonth?: string;
  submitLabel: string;
  footnote?: ReactNode;
  onSubmit: (a: PlanAnswers) => void | Promise<void>;
}) {
  const theme = useTheme();
  const [freeDays, setFreeDays] = useState<string[]>(initial?.freeDays ?? []);
  const [home, setHome] = useState(initial?.home ? (findAirport(initial.home) ?? null) : null);
  const [pace, setPace] = useState<Pace | undefined>(initial?.pace);
  const [interests, setInterests] = useState<Interest[]>(initial?.interests ?? []);
  const [mustDo, setMustDo] = useState(initial?.mustDo ?? '');
  const [avoid, setAvoid] = useState(initial?.avoid ?? '');
  const [budget, setBudget] = useState<Budget>(initial?.budget ?? DEFAULT_BUDGET);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];

  return (
    <View style={styles.form}>
      <Label>Which days work for you?</Label>
      <FreeDaysPicker value={freeDays} onChange={setFreeDays} startMonth={startMonth} />

      <AirportField label="Leaving from" value={home} onChange={setHome} />

      <Label>Pace</Label>
      <View style={styles.wrapRow}>
        {PACES.map((p) => (
          <Pressable key={p} accessibilityRole="radio" accessibilityState={{ checked: pace === p }} onPress={() => setPace(pace === p ? undefined : p)}>
            <Pill label={PACE_NAME[p]} tone={pace === p ? 'tint' : 'neutral'} />
          </Pressable>
        ))}
      </View>

      <Label>You’re into</Label>
      <View style={styles.wrapRow}>
        {INTERESTS.map((i) => {
          const on = interests.includes(i);
          return (
            <Pressable
              key={i}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: on }}
              onPress={() => setInterests((all) => (on ? all.filter((x) => x !== i) : [...all, i]))}>
              <Pill label={INTEREST_LABEL[i]} tone={on ? 'tint' : 'neutral'} />
            </Pressable>
          );
        })}
      </View>

      <Label hint="optional · shown with your name">Must-do</Label>
      <TextInput
        value={mustDo}
        onChangeText={setMustDo}
        maxLength={MUST_DO_MAX}
        placeholder="e.g. Sintra day trip"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="Must-do"
        style={input}
      />
      <Label hint="optional · shown without your name">Dealbreaker</Label>
      <TextInput
        value={avoid}
        onChangeText={setAvoid}
        maxLength={AVOID_MAX}
        placeholder="e.g. no 6am starts"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="Dealbreaker"
        style={input}
      />

      <View style={styles.rowCenter}>
        <Label>Budget</Label>
        <Pill tone="success" label="🔒 Only you" />
      </View>
      <BudgetScale value={budget} onChange={setBudget} />
      <ThemedText type="small" themeColor="textSecondary">
        {budgetSign(budget)} {BUDGET_NAME[budget].toLowerCase()}: {budgetRange(budget)}. The group only sees the level that fits everyone.
      </ThemedText>

      <Button
        label={busy ? 'Saving…' : submitLabel}
        onPress={async () => {
          if (busy) return;
          setError(null);
          setBusy(true);
          try {
            await onSubmit(cleanAnswers({ freeDays, home: home?.code, pace, interests, mustDo, avoid, budget }));
          } catch (e) {
            setError((e as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      {error ? <ThemedText type="small" themeColor="warning">{error}</ThemedText> : null}
      {footnote ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.center}>
          {footnote}
        </ThemedText>
      ) : null}
    </View>
  );
}

function Label({ children, hint }: { children: ReactNode; hint?: string }) {
  return (
    <ThemedText type="smallBold" style={styles.label}>
      {children}
      {hint ? <ThemedText type="small" themeColor="textSecondary">{`  ${hint}`}</ThemedText> : null}
    </ThemedText>
  );
}

export function TextLink({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={6}>
      <ThemedText type="smallBold" themeColor="tint">
        {label}
      </ThemedText>
    </Pressable>
  );
}

// The shared draft -----------------------------------------------------------------

export function ReasonPills({ reasons }: { reasons: Reason[] }) {
  if (!reasons.length) return null;
  return (
    <View style={styles.wrapRow}>
      {reasons.map((r) => (
        <Pill key={r.label} label={r.label} tone={r.tone} />
      ))}
    </View>
  );
}

/** A suggestion to replace a stop that the group is split on. */
export function SplitCard({
  original,
  s,
  name,
  canDecide,
  onSplit,
  onDecide,
}: {
  original: string;
  s: Suggestion;
  name: (id: string) => string;
  canDecide: boolean;
  onSplit: () => void;
  onDecide: (how: 'add' | 'dismiss') => void;
}) {
  const theme = useTheme();
  const leaning = s.up.length > s.down.length ? 'add' : s.up.length < s.down.length ? 'dismiss' : null;
  return (
    <View style={[styles.split, { borderColor: theme.tint, backgroundColor: theme.tintSoft }]}>
      <ThemedText type="smallBold">{s.stop.startTime ? `${s.stop.startTime}: the group is split` : 'The group is split'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {name(s.byId)} suggested {s.stop.title} instead of {original}.
      </ThemedText>
      <View style={styles.halves}>
        {[
          { title: original, ids: s.down },
          { title: s.stop.title, ids: s.up },
        ].map((h) => (
          <Card key={h.title} style={styles.half}>
            <ThemedText type="smallBold" numberOfLines={2}>
              {h.title}
            </ThemedText>
            <AvatarStack names={h.ids.map(name)} size={22} />
          </Card>
        ))}
      </View>
      {canDecide ? (
        <View style={styles.rowWrap}>
          <Button label="Split up" onPress={onSplit} />
          {leaning ? (
            <Button
              variant="secondary"
              label={leaning === 'add' ? `Go with ${shorten(s.stop.title)}` : `Keep ${shorten(original)}`}
              onPress={() => onDecide(leaning)}
            />
          ) : null}
        </View>
      ) : (
        <ThemedText type="small" themeColor="textSecondary">
          The organizer or anyone who can edit can split the group up for this one, so each side does their pick.
        </ThemedText>
      )}
    </View>
  );
}

const shorten = (t: string) => (t.length > 22 ? `${t.slice(0, 20)}…` : t);

/** An open suggestion: vote on it, and add or dismiss it if you can edit. */
export function SuggestionCard({
  s,
  me,
  name,
  insteadOf,
  dayLabel,
  canDecide,
  onVote,
  onDecide,
}: {
  s: Suggestion;
  me: string;
  name: (id: string) => string;
  insteadOf?: string;
  dayLabel: string;
  canDecide: boolean;
  onVote: (v: 'up' | 'down' | 'none') => void;
  onDecide: (how: 'add' | 'dismiss') => void;
}) {
  const up = s.up.includes(me);
  const down = s.down.includes(me);
  return (
    <Card>
      <View style={styles.rowCenter}>
        <View style={styles.flex}>
          <ThemedText type="small" themeColor="textSecondary">
            {name(s.byId) === 'You' ? 'You suggested' : `Suggested by ${name(s.byId)}`} · {dayLabel}
            {s.stop.startTime ? ` · ${s.stop.startTime}` : ''}
          </ThemedText>
          <ThemedText type="smallBold">{s.stop.title}</ThemedText>
          {insteadOf ? (
            <ThemedText type="small" themeColor="textSecondary">
              Instead of {insteadOf}
            </ThemedText>
          ) : null}
        </View>
      </View>
      <View style={styles.rowWrap}>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: up }} onPress={() => onVote(up ? 'none' : 'up')}>
          <Pill tone={up ? 'success' : 'neutral'} label={`▲ ${s.up.length} want it`} />
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityState={{ selected: down }} onPress={() => onVote(down ? 'none' : 'down')}>
          <Pill tone={down ? 'warning' : 'neutral'} label={`${insteadOf ? 'Keep the plan' : 'Skip it'} · ${s.down.length}`} />
        </Pressable>
      </View>
      {canDecide ? (
        <View style={styles.rowWrap}>
          <TextLink label={insteadOf ? 'Swap it in' : 'Add to the plan'} onPress={() => onDecide('add')} />
          <TextLink label="Dismiss" onPress={() => onDecide('dismiss')} />
        </View>
      ) : null}
    </Card>
  );
}

/** "Draft · only people you invite can see it" and the like. */
export function DraftBar({ text, tone = 'warning' }: { text: string; tone?: 'warning' | 'tint' }) {
  const theme = useTheme();
  return (
    <View style={[styles.bar, { backgroundColor: tone === 'tint' ? theme.tintSoft : theme.warningSoft }]}>
      <ThemedText type="small" style={{ color: tone === 'tint' ? theme.tint : theme.warning, fontFamily: FontFamily[600] }}>
        {text}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontFamily: FontFamily[800] },
  stack: { flexDirection: 'row', alignItems: 'center' },
  stackItem: { borderWidth: 2, borderRadius: 999 },
  people: { paddingVertical: Spacing.one, gap: 0 },
  person: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingVertical: Spacing.two },
  seg: { flexDirection: 'row', borderWidth: StyleSheet.hairlineWidth, borderRadius: Radius.pill, padding: 3 },
  segItem: { paddingHorizontal: 9, paddingVertical: 4, borderRadius: Radius.pill },
  segText: { fontFamily: FontFamily[700], fontSize: 12 },
  calCard: { gap: Spacing.two },
  calHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: Spacing.one },
  week: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center' },
  cell: { flex: 1, aspectRatio: 1.15, padding: 2 },
  day: { flex: 1, borderRadius: Radius.sm, alignItems: 'center', justifyContent: 'center' },
  legend: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  legendBox: { width: 12, height: 12, borderRadius: 3 },
  rowCenter: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  rowWrap: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  form: { gap: Spacing.two },
  label: { marginTop: Spacing.two },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontFamily: FontFamily[500],
    fontSize: 15,
  },
  split: { borderWidth: 1.5, borderStyle: 'dashed', borderRadius: Radius.lg, padding: Spacing.three, gap: Spacing.two },
  halves: { flexDirection: 'row', gap: Spacing.two },
  half: { flex: 1, padding: Spacing.two, gap: 6 },
  bar: { borderRadius: Radius.sm, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two },
});
