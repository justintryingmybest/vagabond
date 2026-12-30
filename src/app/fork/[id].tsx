/** "Make it yours": fork a public trip with your own dates and stops. Asks for sign-in first. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { FlightEditor } from '@/components/flight-editor';
import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/data/auth';
import { usePublicTrip } from '@/data/public-trip';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { addDays, isIsoDate } from '@/lib/dates';
import { checkFlight, flightJourneys, flightStop, tripCenter, type MyFlight } from '@/lib/flights';
import { uuid, type AddedStop } from '@/lib/trip-ops';
import type { Trip } from '@/lib/types';

/** A flight the traveler is typing in: either replacing one of the author's journeys or added. */
type Draft = MyFlight & { key: string; dayId: string; journeyId?: string };

export default function ForkScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const auth = useAuth();
  const page = usePublicTrip(id);

  if (page.state === 'loading') {
    return (
      <Screen inTabs={false} title="Loading trip…">
        <ActivityIndicator />
      </Screen>
    );
  }
  if (page.state === 'missing') {
    return (
      <Screen inTabs={false} title="Trip not found">
        <ThemedText themeColor="textSecondary">This trip isn’t public, or its link has changed.</ThemedText>
      </Screen>
    );
  }

  const signedIn = !!auth.session || auth.demo;
  if (!signedIn) {
    return (
      <Screen
        inTabs={false}
        title="Sign in to fork"
        subtitle={`Make a copy of “${page.trip.title}” that you can change and plan with friends.`}>
        <Stack.Screen options={{ title: 'Fork this trip' }} />
        <SignInForm allowDemo={false} />
      </Screen>
    );
  }
  return <MakeItYours trip={page.trip} authorName={page.author.name} />;
}

function MakeItYours({ trip, authorName }: { trip: Trip; authorName: string }) {
  const store = useTrips();
  const theme = useTheme();
  const [title, setTitle] = useState(`${trip.title} (my version)`);
  const [startDate, setStartDate] = useState(trip.startDate);
  const [dropped, setDropped] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const toggle = (stopId: string) =>
    setDropped((d) => {
      const next = new Set(d);
      if (next.has(stopId)) next.delete(stopId);
      else next.add(stopId);
      return next;
    });
  const [droppedDays, setDroppedDays] = useState<Set<string>>(new Set());
  const toggleDay = (dayId: string) =>
    setDroppedDays((d) => {
      const next = new Set(d);
      if (next.has(dayId)) next.delete(dayId);
      else next.add(dayId);
      return next;
    });
  const journeys = useMemo(() => flightJourneys(trip), [trip]);
  const [mine, setMine] = useState<Draft[]>([]);
  const editDraft = (key: string, patch: Partial<Draft>) =>
    setMine((m) => m.map((d) => (d.key === key ? { ...d, ...patch } : d)));
  const removeDraft = (key: string) => setMine((m) => m.filter((d) => d.key !== key));
  /** Author's flight stops that one of your flights takes the place of. */
  const replaced = new Set(
    mine.flatMap((d) => journeys.find((j) => j.id === d.journeyId)?.stopIds ?? []),
  );
  const flightDays = new Set(mine.map((d) => d.dayId));
  // A day counts as skipped when it's switched off, or none of its stops are kept and none of your flights land on it.
  const skippedDays = trip.days
    .filter(
      (d) =>
        droppedDays.has(d.id) ||
        (!flightDays.has(d.id) && d.stops.length > 0 && d.stops.every((s) => dropped.has(s.id) || replaced.has(s.id))),
    )
    .map((d) => d.id);
  const dayChoices = trip.days
    .map((d, i) => ({ id: d.id, label: `Day ${i + 1}`, i }))
    .filter((d) => !droppedDays.has(d.id))
    .map(({ id, label }) => ({ id, label }));
  const useMine = (j: (typeof journeys)[number]) => {
    setDropped((d) => {
      const next = new Set(d);
      for (const id of j.stopIds) next.delete(id);
      return next;
    });
    setMine((m) => [...m, { key: uuid(), journeyId: j.id, dayId: j.dayId, from: j.from ?? '', to: j.to ?? '' }]);
  };
  const dropJourney = (j: (typeof journeys)[number], drop: boolean) =>
    setDropped((d) => {
      const next = new Set(d);
      for (const id of j.stopIds) {
        if (drop) next.add(id);
        else next.delete(id);
      }
      return next;
    });
  const addFlight = () =>
    setMine((m) => [...m, { key: uuid(), dayId: dayChoices[0]?.id ?? trip.days[0].id, from: '', to: '' }]);
  const dayCount = Math.max(1, trip.days.length - skippedDays.length);
  const kept = trip.days
    .filter((d) => !skippedDays.includes(d.id))
    .reduce((n, d) => n + d.stops.filter((s) => !dropped.has(s.id) && !replaced.has(s.id)).length, 0);
  const total = trip.days.reduce((n, d) => n + d.stops.length, 0);
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  const create = () => {
    if (!isIsoDate(startDate)) return setError('Enter the start date as YYYY-MM-DD, for example 2027-05-08.');
    for (const [i, d] of mine.entries()) {
      const problem = checkFlight(d);
      if (problem) return setError(`Your flight ${mine.length > 1 ? `${i + 1} ` : ''}needs a fix. ${problem}`);
    }
    const center = tripCenter(trip);
    const addStops: AddedStop[] = mine.map((d) => {
      const j = journeys.find((x) => x.id === d.journeyId);
      const day = trip.days.find((x) => x.id === d.dayId);
      const fallback =
        j?.legs[0].location ?? day?.stops.find((s) => s.kind !== 'flight')?.location ?? center ?? trip.days[0].stops[0]?.location ?? { lat: 0, lng: 0 };
      return {
        dayId: d.dayId,
        stop: flightStop(d, `s-${uuid()}`, store.currentUserId, center, fallback),
        ...(j ? { replaces: j.stopIds } : {}),
      };
    });
    const newId = store.fork(trip, { title, startDate, dropStopIds: [...dropped], dropDayIds: skippedDays, addStops });
    if (newId) router.replace({ pathname: '/trip/[id]', params: { id: newId } });
  };

  return (
    <Screen inTabs={false} title="Make it yours" subtitle={`Forked from “${trip.title}” by ${authorName}`}>
      <Stack.Screen options={{ title: 'Fork this trip' }} />

      <SectionTitle>Your trip</SectionTitle>
      <Card>
        <ThemedText type="smallBold">Name</ThemedText>
        <TextInput value={title} onChangeText={setTitle} style={inputStyle} accessibilityLabel="Trip name" />
        <ThemedText type="smallBold">Start date</ThemedText>
        <TextInput
          value={startDate}
          onChangeText={setStartDate}
          placeholder="YYYY-MM-DD"
          autoCapitalize="none"
          style={inputStyle}
          accessibilityLabel="Start date"
        />
        <ThemedText type="small" themeColor="textSecondary">
          {isIsoDate(startDate)
            ? `${dayCount} days, ${formatRange(startDate, addDays(startDate, dayCount - 1))}. Skipped days are taken out and the rest move up.`
            : `Every day moves with it, so the plan stays in order.`}
        </ThemedText>
      </Card>

      <SectionTitle>Flights</SectionTitle>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapBottom}>
        {journeys.length
          ? `Flying from somewhere else? Swap in your own flights, or remove ${authorName}’s.`
          : 'Add the flights that get you there and home.'}
      </ThemedText>
      {journeys.map((j) => {
        const draft = mine.find((d) => d.journeyId === j.id);
        const dayIndex = trip.days.findIndex((d) => d.id === j.dayId);
        const dayOff = droppedDays.has(j.dayId);
        const removed = !draft && j.stopIds.every((id) => dropped.has(id));
        return (
          <Card key={j.id} style={styles.day}>
            <View style={styles.dayHead}>
              <View style={styles.flex}>
                <ThemedText type="small" themeColor="textSecondary">
                  {`Day ${dayIndex + 1}${draft ? ` · ${authorName}’s flight, replaced` : dayOff ? ' · day skipped' : removed ? ' · removed' : ''}`}
                </ThemedText>
                {j.legs.map((s) => (
                  <ThemedText
                    key={s.id}
                    type="smallBold"
                    themeColor={draft || dayOff || removed ? 'textSecondary' : 'text'}
                    style={draft || dayOff || removed ? styles.struck : undefined}>
                    {s.title}
                  </ThemedText>
                ))}
              </View>
            </View>
            {dayOff ? null : draft ? (
              <>
                <FlightEditor
                  value={draft}
                  onChange={(v) => editDraft(draft.key, v)}
                  dayId={draft.dayId}
                  onDay={(dayId) => editDraft(draft.key, { dayId })}
                  days={dayChoices}
                />
                <ThemedText type="small" themeColor="textSecondary">
                  Check the stops around this flight too, like rides to and from the airport.
                </ThemedText>
                <View style={styles.rowActions}>
                  <TextAction label={`Keep ${authorName}’s flight`} onPress={() => removeDraft(draft.key)} />
                </View>
              </>
            ) : (
              <View style={styles.rowActions}>
                {removed ? (
                  <TextAction label="Keep it" onPress={() => dropJourney(j, false)} />
                ) : (
                  <>
                    <TextAction label="Use my own flight" onPress={() => useMine(j)} />
                    <TextAction label="Remove" onPress={() => dropJourney(j, true)} />
                  </>
                )}
              </View>
            )}
          </Card>
        );
      })}
      {mine
        .filter((d) => !d.journeyId)
        .map((d) => (
          <Card key={d.key} style={styles.day}>
            <ThemedText type="smallBold">Your flight</ThemedText>
            <FlightEditor
              value={d}
              onChange={(v) => editDraft(d.key, v)}
              dayId={d.dayId}
              onDay={(dayId) => editDraft(d.key, { dayId })}
              days={dayChoices}
            />
            <View style={styles.rowActions}>
              <TextAction label="Remove" onPress={() => removeDraft(d.key)} />
            </View>
          </Card>
        ))}
      <View style={styles.rowActions}>
        <TextAction label="+ Add a flight" onPress={addFlight} />
      </View>

      <SectionTitle>{`Stops · keeping ${kept} of ${total}`}</SectionTitle>
      {trip.days.map((day, i) => (
        <Card key={day.id} style={styles.day}>
          <View style={styles.dayHead}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>{`Day ${i + 1}${day.title ? ` · ${day.title}` : ''}`}</ThemedText>
            <Pressable accessibilityRole="button" onPress={() => toggleDay(day.id)} hitSlop={8}>
              <ThemedText type="small" themeColor="tint">
                {skippedDays.includes(day.id) ? 'Keep day' : 'Skip day'}
              </ThemedText>
            </Pressable>
          </View>
          {day.stops.map((s) => {
            const dayOff = droppedDays.has(day.id);
            const swapped = replaced.has(s.id);
            const keep = !dayOff && !swapped && !dropped.has(s.id);
            return (
              <Pressable
                key={s.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: keep }}
                disabled={dayOff || swapped}
                onPress={() => toggle(s.id)}
                style={styles.stop}>
                <View
                  style={[
                    styles.check,
                    { borderColor: keep ? theme.tint : theme.border, backgroundColor: keep ? theme.tint : 'transparent' },
                  ]}>
                  {keep ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
                </View>
                <ThemedText type="small" themeColor={keep ? 'text' : 'textSecondary'} style={styles.flex}>
                  {s.title}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {swapped ? 'Yours instead' : keep ? 'Keep' : 'Skip'}
                </ThemedText>
              </Pressable>
            );
          })}
        </Card>
      ))}

      {error ? (
        <ThemedText type="small" style={[styles.gapTop, { color: theme.warning }]}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        <Button label="Create my trip" onPress={create} />
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
        {`Photos, costs and bookings stay with ${authorName}. Your trip keeps a “forked from” credit.`}
      </ThemedText>
    </Screen>
  );
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <ThemedText type="smallBold" themeColor="tint">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const formatRange = (a: string, b: string) => {
  const f = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  return `${f(a)} to ${f(b)}`;
};

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  day: { marginBottom: Spacing.two },
  dayHead: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  stop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 700 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.four },
  gapTop: { marginTop: Spacing.two },
  gapBottom: { marginBottom: Spacing.two },
  rowActions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.three, marginTop: Spacing.one },
  struck: { textDecorationLine: 'line-through' },
});
