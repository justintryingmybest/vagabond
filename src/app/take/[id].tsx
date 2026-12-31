/**
 * Take part of a published trip: one stop, or some of its days, into a new
 * trip or one you're planning. Taking days from two trips into the same one
 * mixes them. Every piece keeps its traveler's credit (src/lib/pieces.ts).
 * Works without an account, like forking.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { DateField } from '@/components/date-picker';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePublicTrip } from '@/data/public-trip';
import { useTrips, type TakeInto } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { isIsoDate, nextOccurrence } from '@/lib/dates';
import { canTakeStop, pieceTitle, type PiecePick } from '@/lib/pieces';
import { takeOf, verdictLabel } from '@/lib/review';
import type { Trip } from '@/lib/types';

export default function TakeScreen() {
  const { id, day, stop } = useLocalSearchParams<{ id: string; day?: string; stop?: string }>();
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
  return <Take trip={page.trip} authorName={page.author.name} dayId={day} stopId={stop} />;
}

function Take({ trip, authorName, dayId, stopId }: { trip: Trip; authorName: string; dayId?: string; stopId?: string }) {
  const store = useTrips();
  const theme = useTheme();
  const me = store.currentUserId;
  const stop = stopId ? trip.days.flatMap((d) => d.stops).find((s) => s.id === stopId && canTakeStop(s)) : undefined;
  const [days, setDays] = useState<Set<string>>(() => new Set(dayId ? [dayId] : trip.days.slice(0, 1).map((d) => d.id)));
  const pick: PiecePick = stop ? { stopId: stop.id } : { dayIds: trip.days.filter((d) => days.has(d.id)).map((d) => d.id) };
  // Trips you're planning that you can change. Published ones are finished, so they're left out.
  const mine = store.trips.filter(
    (t) => t.id !== trip.id && !t.publishedAt && t.members.some((m) => m.userId === me && m.role !== 'viewer'),
  );
  const [dest, setDest] = useState<string>('new');
  const target = mine.find((t) => t.id === dest);
  const [onto, setOnto] = useState<string>('end');
  const firstDay = stop ? trip.days.find((d) => d.stops.includes(stop)) : trip.days.find((d) => days.has(d.id));
  const [startDate, setStartDate] = useState(() => nextOccurrence(firstDay?.date ?? trip.startDate));
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  const toggleDay = (d: string) =>
    setDays((all) => {
      const next = new Set(all);
      if (next.has(d)) next.delete(d);
      else next.add(d);
      return next;
    });

  const take = () => {
    if (!stop && !days.size) return setError('Pick at least one day.');
    let into: TakeInto;
    if (!target) {
      if (!isIsoDate(startDate)) return setError('Pick a start date.');
      into = { newTrip: { title, startDate } };
    } else {
      // A stop always lands on one of your days; days can go after your last day instead.
      const dayOnto = onto !== 'end' && target.days.some((d) => d.id === onto) ? onto : undefined;
      if (stop && !dayOnto && !target.days.length) return setError('That trip has no days yet. Add the stop to a new trip instead.');
      into = { tripId: target.id, target: dayOnto ? { dayId: dayOnto } : stop ? { dayId: target.days[target.days.length - 1].id } : { atEnd: true } };
    }
    const newId = store.takePieces(trip, authorName, pick, into);
    if (newId) router.replace({ pathname: '/trip/[id]', params: { id: newId } });
  };

  const what = stop ? stop.title : days.size === 1 ? 'this day' : `these ${days.size} days`;

  return (
    <Screen inTabs={false} title={stop ? 'Add a stop to your trip' : 'Take days from this trip'} subtitle={`From “${trip.title}” by ${authorName}`}>
      <Stack.Screen options={{ title: stop ? 'Add to my trip' : 'Take days' }} />

      {stop ? (
        <Card style={styles.card}>
          <ThemedText type="smallBold">{stop.title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {[stop.startTime, stop.kind].filter(Boolean).join(' · ')}
          </ThemedText>
          {takeOf(stop)?.verdict ? (
            <ThemedText type="small" themeColor="tint">{`${authorName}: ${verdictLabel(takeOf(stop)!.verdict!)}`}</ThemedText>
          ) : null}
        </Card>
      ) : (
        <>
          <SectionTitle>{`Which days? · ${days.size} picked`}</SectionTitle>
          <Card style={styles.card}>
            {trip.days.map((d, i) => {
              const on = days.has(d.id);
              const count = d.stops.filter(canTakeStop).length;
              return (
                <Pressable
                  key={d.id}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: on }}
                  onPress={() => toggleDay(d.id)}
                  style={styles.row}>
                  <View style={[styles.check, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tint : 'transparent' }]}>
                    {on ? <ThemedText style={styles.tick}>✓</ThemedText> : null}
                  </View>
                  <View style={styles.flex}>
                    <ThemedText type="small">{`Day ${i + 1}${d.title ? ` · ${d.title}` : ''}`}</ThemedText>
                    <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                      {count ? `${count} stop${count === 1 ? '' : 's'}: ${d.stops.filter(canTakeStop).map((s) => s.title).join(', ')}` : 'No stops'}
                    </ThemedText>
                  </View>
                </Pressable>
              );
            })}
          </Card>
        </>
      )}

      <SectionTitle>Where should it go?</SectionTitle>
      <View style={styles.choices}>
        <Choice label="A new trip" on={!target} onPress={() => setDest('new')} />
        {mine.map((t) => (
          <Choice key={t.id} label={`${t.coverEmoji} ${t.title}`} on={dest === t.id} onPress={() => { setDest(t.id); setOnto(stop && t.days.length ? t.days[0].id : 'end'); }} />
        ))}
      </View>

      {target ? (
        <Card style={[styles.card, styles.gapTop]}>
          <ThemedText type="smallBold">{stop ? 'Which day?' : 'Where in your trip?'}</ThemedText>
          <View style={styles.choices}>
            {stop ? null : (
              <Choice label={`New day${days.size === 1 ? '' : 's'} after your last day`} on={onto === 'end'} onPress={() => setOnto('end')} />
            )}
            {target.days.map((d, i) => (
              <Choice key={d.id} label={`${stop ? '' : 'Onto '}Day ${i + 1}${d.title ? ` · ${d.title}` : ''}`} on={onto === d.id} onPress={() => setOnto(d.id)} />
            ))}
          </View>
          <ThemedText type="small" themeColor="textSecondary">
            {onto === 'end' && !stop
              ? 'Your trip gets longer by the days you take.'
              : 'Stops go in by their start time.'}
          </ThemedText>
        </Card>
      ) : (
        <Card style={[styles.card, styles.gapTop]}>
          <DateField label="When are you going?" value={startDate} onChange={setStartDate} />
          <ThemedText type="smallBold">Name</ThemedText>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={pieceTitle(trip, pick)}
            placeholderTextColor={theme.textSecondary}
            style={inputStyle}
            accessibilityLabel="Trip name"
          />
        </Card>
      )}

      <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
        {`${authorName}’s ratings and notes come along, with their name on them. Their photos, bookings and what they paid stay on their trip.`}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
        Mixing trips? Take days from here, then open another trip and add its days to the same trip.
      </ThemedText>

      {error ? (
        <ThemedText type="small" themeColor="warning" style={styles.gapTop}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        <Button label={target ? `Add ${what} to ${target.title}` : `Start a trip with ${what}`} onPress={take} />
      </View>
    </Screen>
  );
}

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.choice, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : 'transparent' }]}>
      <ThemedText type="small" style={on ? { color: theme.tint } : undefined} numberOfLines={1}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 700 },
  flex: { flex: 1 },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, minHeight: 44, justifyContent: 'center', maxWidth: '100%' },
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.four },
  gapTop: { marginTop: Spacing.two },
});
