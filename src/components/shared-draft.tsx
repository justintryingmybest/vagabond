/**
 * The shared draft: the trip page when friends are planning together. Shows
 * what changed since you last looked, what the group asked for, why each stop
 * is there, where the group is split, and suggestions to vote on.
 */
import { router } from 'expo-router';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AvatarStack, DraftBar, ReasonPills, SplitCard, SuggestionCard, TextLink } from '@/components/group-ui';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { loadSnapshot, saveSnapshot, useGroupPlan } from '@/data/use-group';
import { useTheme } from '@/hooks/use-theme';
import { BUDGET_NAME, budgetSign } from '@/lib/budget';
import { centroid } from '@/lib/geo';
import {
  blendedInterests,
  changesSince,
  emptyPlan,
  groupPace,
  INTEREST_WORD,
  PACE_NAME,
  snapshotOf,
  splitSuggestions,
  stopReasons,
  type GroupPlan,
  type Reason,
  type Suggestion,
} from '@/lib/group';
import type { Stop, Trip } from '@/lib/types';

type DraftValue = {
  on: boolean;
  plan: GroupPlan;
  /** Can change stops: can edit, and the plan isn't locked (or you're the organizer). */
  canDecide: boolean;
  reasons: (s: Stop) => Reason[];
  /** Split suggestions, by the stop they'd replace. */
  splits: Map<string, Suggestion>;
  resolve: (s: Suggestion, how: 'add' | 'split' | 'dismiss') => void;
  error: string | null;
  loaded: boolean;
};

const Ctx = createContext<DraftValue>({
  on: false,
  plan: emptyPlan(),
  canDecide: false,
  reasons: () => [],
  splits: new Map(),
  resolve: () => {},
  error: null,
  loaded: false,
});

export const useSharedDraft = () => useContext(Ctx);

/** Who can do what on a trip. */
export function tripPowers(trip: Trip, me: string) {
  const role = trip.members.find((m) => m.userId === me)?.role;
  const isOwner = trip.authorId === me;
  const canEdit = role === 'owner' || role === 'editor';
  return {
    role,
    isMember: !!role,
    isOwner,
    canEdit,
    /** Changes stops directly, rather than suggesting them. */
    canChangePlan: canEdit && (!trip.lockedAt || isOwner),
  };
}

export function SharedDraftProvider({ trip, children }: { trip: Trip; children: ReactNode }) {
  const store = useTrips();
  const me = store.currentUserId;
  const powers = tripPowers(trip, me);
  const on = powers.isMember && trip.members.length > 1;
  const { plan, error, loaded } = useGroupPlan(trip, on);
  const [actionError, setActionError] = useState<string | null>(null);
  const value = useMemo<DraftValue>(() => {
    const splits = new Map(splitSuggestions(trip, plan.suggestions).map((s) => [s.insteadOf!, s]));
    return {
      on,
      plan,
      canDecide: powers.canChangePlan,
      reasons: (s) => (on ? stopReasons(s, plan.people, store.userName) : []),
      splits,
      resolve: (s, how) => {
        setActionError(null);
        store.resolveSuggestion(trip.id, s, how).catch((e: Error) => setActionError(e.message));
      },
      error: actionError ?? error,
      loaded,
    };
  }, [on, plan, powers.canChangePlan, trip, store, actionError, error, loaded]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

/** Under the travelers: what changed, what the group asked for, and the lock. */
export function SharedDraftHeader({ trip }: { trip: Trip }) {
  const store = useTrips();
  const me = store.currentUserId;
  const { on, plan, error, loaded } = useSharedDraft();
  const powers = tripPowers(trip, me);
  const [changes, setChanges] = useState<string[]>([]);
  const looked = useRef(false);

  // Compare with the last look once the group plan has loaded, then remember this look.
  useEffect(() => {
    if (!on || looked.current || !loaded) return;
    looked.current = true;
    const before = loadSnapshot(me, trip.id);
    const lines = changesSince(before, trip, plan.suggestions, me, store.userName);
    const t = setTimeout(() => setChanges(lines), 0);
    saveSnapshot(me, trip.id, snapshotOf(trip, plan.suggestions));
    return () => clearTimeout(t);
  }, [on, loaded, plan, trip, me, store.userName]);
  // Keep the memory current while the page is open, so the next look starts from here.
  useEffect(() => {
    if (on && looked.current) saveSnapshot(me, trip.id, snapshotOf(trip, plan.suggestions));
  }, [on, trip, plan, me]);

  if (!on) return null;
  const pace = groupPace(plan.people);
  const answered = plan.people.filter((p) => p.answered).length;
  const interests = blendedInterests(plan.people);
  const facts = [
    plan.budget ? `${budgetSign(plan.budget)} ${BUDGET_NAME[plan.budget].toLowerCase()} fits everyone` : null,
    pace ? `${PACE_NAME[pace.pace].toLowerCase()} pace (${pace.count} of ${pace.of} asked)` : null,
    interests.length ? `into ${interests.map((i) => INTEREST_WORD[i]).join(', ')}` : null,
  ].filter(Boolean);

  return (
    <View style={styles.header}>
      {changes.length ? (
        <DraftBar tone="tint" text={`● ${changes.length} ${changes.length === 1 ? 'change' : 'changes'} since you last looked · ${changes.join(', ')}`} />
      ) : null}
      {trip.lockedAt ? (
        <DraftBar
          text={
            powers.isOwner
              ? '🔒 You locked the plan. Friends can still skip stops, book and split costs, and suggest changes to you.'
              : `🔒 ${store.userName(trip.authorId)} locked the plan. You can still skip stops, book and split costs.`
          }
        />
      ) : null}
      <Card style={styles.summary}>
        <View style={styles.row}>
          <AvatarStack names={trip.members.map((m) => store.userName(m.userId))} />
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            {answered} of {trip.members.length} added dates and preferences
          </ThemedText>
        </View>
        {facts.length ? <ThemedText type="small">Planned for the group: {facts.join(' · ')}.</ThemedText> : null}
        {plan.avoid.length ? (
          <ThemedText type="small" themeColor="textSecondary">
            Avoiding (shared without names): {plan.avoid.join('; ')}
          </ThemedText>
        ) : null}
        <View style={styles.row}>
          <TextLink label="Who’s coming, dates and preferences ›" onPress={() => router.push({ pathname: '/group/[id]', params: { id: trip.id } })} />
        </View>
        {powers.isOwner && !trip.publishedAt ? (
          <TextLink
            label={trip.lockedAt ? 'Unlock the plan' : '🔒 Lock the plan'}
            onPress={() => store.lockPlan(trip.id, !trip.lockedAt)}
          />
        ) : null}
        {error ? (
          <ThemedText type="small" themeColor="warning">
            {error}
          </ThemedText>
        ) : null}
      </Card>
    </View>
  );
}

/** A stop's reasons, and the split card for it if the group is split on it. */
export function StopGroupBits({ stop }: { stop: Stop }) {
  const { reasons } = useSharedDraft();
  return <ReasonPills reasons={reasons(stop)} />;
}

export function StopSplit({ stop }: { stop: Stop }) {
  const store = useTrips();
  const { splits, canDecide, resolve } = useSharedDraft();
  const s = splits.get(stop.id);
  if (!s) return null;
  return (
    <SplitCard
      original={stop.title}
      s={s}
      name={store.userName}
      canDecide={canDecide}
      onSplit={() => resolve(s, 'split')}
      onDecide={(how) => resolve(s, how)}
    />
  );
}

/** Open suggestions, a way to suggest a stop, and quick votes. */
export function SuggestionsSection({ trip }: { trip: Trip }) {
  const store = useTrips();
  const theme = useTheme();
  const me = store.currentUserId;
  const { on, plan, canDecide, splits, resolve } = useSharedDraft();
  const powers = tripPowers(trip, me);
  const [form, setForm] = useState<'stop' | 'vote' | null>(null);
  const [title, setTitle] = useState('');
  const [dayId, setDayId] = useState(trip.days[0]?.id ?? '');
  const [instead, setInstead] = useState<string | undefined>(undefined);
  const [time, setTime] = useState('');
  const [question, setQuestion] = useState('');
  const [options, setOptions] = useState(['', '']);
  const [status, setStatus] = useState<string | null>(null);
  if (!on || trip.publishedAt || !trip.days.length) return null;

  const stopsById = new Map(trip.days.flatMap((d) => d.stops.map((s) => [s.id, s])));
  const open = plan.suggestions.filter((s) => s.status === 'open' && !(s.insteadOf && splits.get(s.insteadOf)?.id === s.id));
  const dayLabel = (id: string) => {
    const i = trip.days.findIndex((d) => d.id === id);
    return i >= 0 ? `Day ${i + 1}` : 'A day';
  };
  const day = trip.days.find((d) => d.id === dayId) ?? trip.days[0];
  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  async function suggest() {
    setStatus(null);
    const name = title.trim();
    if (name.length < 2) return setStatus('Give the stop a name.');
    if (time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) return setStatus('Times look like 19:30.');
    const near = day.stops.filter((s) => !s.homeTravel).map((s) => s.location);
    const all = trip.days.flatMap((d) => d.stops.filter((s) => !s.homeTravel).map((s) => s.location));
    const location = near.length ? centroid(near) : all.length ? centroid(all) : undefined;
    if (!location) return setStatus('Add a first stop to the plan, then suggest more around it.');
    const replaced = instead ? stopsById.get(instead) : undefined;
    try {
      await store.suggestStop(
        trip.id,
        day.id,
        {
          title: name,
          kind: 'place',
          location: replaced?.location ?? location,
          tags: replaced?.tags ?? [],
          ...(time ? { startTime: time } : replaced?.startTime ? { startTime: replaced.startTime } : {}),
        },
        instead,
      );
      setTitle('');
      setTime('');
      setInstead(undefined);
      setForm(null);
      setStatus('Suggested. The group can vote on it now.');
    } catch (e) {
      setStatus((e as Error).message);
    }
  }

  return (
    <>
      <SectionTitle>Suggestions</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary">
        {powers.canChangePlan
          ? 'Friends who can only suggest, and anyone who wants a vote first, add ideas here.'
          : trip.lockedAt
            ? 'The plan is locked, but you can still suggest changes for the organizer.'
            : 'Suggest stops for the group to vote on. Someone who can edit adds them.'}
      </ThemedText>
      {open.map((s) => (
        <SuggestionCard
          key={s.id}
          s={s}
          me={me}
          name={store.userName}
          insteadOf={s.insteadOf ? stopsById.get(s.insteadOf)?.title : undefined}
          dayLabel={dayLabel(s.dayId)}
          canDecide={canDecide}
          onVote={(v) => store.voteSuggestion(trip.id, s.id, v).catch((e: Error) => setStatus(e.message))}
          onDecide={(how) => resolve(s, how)}
        />
      ))}

      {form === 'stop' ? (
        <Card>
          <ThemedText type="smallBold">Suggest a stop</ThemedText>
          <TextInput value={title} onChangeText={setTitle} maxLength={80} placeholder="Name, e.g. Fado dinner in Alfama" placeholderTextColor={theme.textSecondary} accessibilityLabel="Stop name" style={input} />
          <ThemedText type="small" themeColor="textSecondary">Which day</ThemedText>
          <View style={styles.wrap}>
            {trip.days.map((d, i) => (
              <Pressable key={d.id} accessibilityRole="radio" accessibilityState={{ checked: d.id === day.id }} onPress={() => { setDayId(d.id); setInstead(undefined); }}>
                <Pill label={`Day ${i + 1}`} tone={d.id === day.id ? 'tint' : 'neutral'} />
              </Pressable>
            ))}
          </View>
          {day.stops.some((s) => !s.homeTravel && s.kind !== 'flight') ? (
            <>
              <ThemedText type="small" themeColor="textSecondary">Instead of (optional)</ThemedText>
              <View style={styles.wrap}>
                {day.stops
                  .filter((s) => !s.homeTravel && s.kind !== 'flight' && !s.anchorId)
                  .map((s) => (
                    <Pressable key={s.id} accessibilityRole="radio" accessibilityState={{ checked: instead === s.id }} onPress={() => setInstead(instead === s.id ? undefined : s.id)}>
                      <Pill label={s.title} tone={instead === s.id ? 'tint' : 'neutral'} />
                    </Pressable>
                  ))}
              </View>
            </>
          ) : null}
          <TextInput value={time} onChangeText={setTime} maxLength={5} placeholder="Time (optional), e.g. 19:30" placeholderTextColor={theme.textSecondary} accessibilityLabel="Time" style={input} />
          <View style={styles.row}>
            <Button label="Suggest" onPress={suggest} />
            <Button variant="secondary" label="Cancel" onPress={() => setForm(null)} />
          </View>
        </Card>
      ) : null}

      {form === 'vote' ? (
        <Card>
          <ThemedText type="smallBold">Quick vote</ThemedText>
          <TextInput value={question} onChangeText={setQuestion} maxLength={120} placeholder="Question, e.g. Saturday dinner?" placeholderTextColor={theme.textSecondary} accessibilityLabel="Question" style={input} />
          {options.map((o, i) => (
            <TextInput
              key={i}
              value={o}
              onChangeText={(t) => setOptions((all) => all.map((x, j) => (j === i ? t : x)))}
              maxLength={80}
              placeholder={`Option ${i + 1}`}
              placeholderTextColor={theme.textSecondary}
              accessibilityLabel={`Option ${i + 1}`}
              style={input}
            />
          ))}
          {options.length < 4 ? <TextLink label="+ Another option" onPress={() => setOptions((all) => [...all, ''])} /> : null}
          <View style={styles.row}>
            <Button
              label="Start the vote"
              onPress={() => {
                try {
                  store.startVote(trip.id, question, options);
                  setQuestion('');
                  setOptions(['', '']);
                  setForm(null);
                  setStatus('Vote started.');
                } catch (e) {
                  setStatus((e as Error).message);
                }
              }}
            />
            <Button variant="secondary" label="Cancel" onPress={() => setForm(null)} />
          </View>
        </Card>
      ) : null}

      {form ? null : (
        <View style={styles.row}>
          <Button variant="secondary" label="Suggest a stop" onPress={() => setForm('stop')} />
          {powers.canChangePlan ? <Button variant="secondary" label="Quick vote" onPress={() => setForm('vote')} /> : null}
        </View>
      )}
      {status ? (
        <ThemedText type="small" themeColor="textSecondary">
          {status}
        </ThemedText>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  header: { gap: Spacing.two, marginTop: Spacing.two },
  summary: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  flex: { flex: 1 },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.three,
    paddingVertical: 10,
    fontFamily: FontFamily[500],
    fontSize: 15,
  },
});
