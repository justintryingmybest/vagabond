/** "Make it yours": fork a public trip with your own dates and stops. Asks for sign-in first. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Screen } from '@/components/screen';
import { SignInForm } from '@/components/sign-in-form';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useAuth } from '@/data/auth';
import { usePublicTrip } from '@/data/public-trip';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { anchorEmoji, anchorLabel, anchorWarnings, eventDate } from '@/lib/anchor';
import { isIsoDate } from '@/lib/dates';
import { forkTrip, type ForkOptions } from '@/lib/trip-ops';
import type { Trip } from '@/lib/types';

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
  const anchor = trip.anchor;
  const [keepAnchor, setKeepAnchor] = useState(true);
  const [anchorDate, setAnchorDate] = useState(anchor?.date ?? '');
  const [anchorTitle, setAnchorTitle] = useState('');
  const keeping = !!anchor && keepAnchor;
  // Without the event, its stops are left out like any skipped stop.
  const isDropped = (stopId: string, anchorId?: string) => dropped.has(stopId) || (!!anchor && !keepAnchor && anchorId === anchor.id);
  const isEventDay = (date: string) => keeping && date === anchor!.date;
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
  // A day counts as skipped when it's switched off or none of its stops are kept.
  const skippedDays = trip.days
    .filter((d) => !isEventDay(d.date))
    .filter((d) => droppedDays.has(d.id) || (d.stops.length > 0 && d.stops.every((s) => isDropped(s.id, s.anchorId))))
    .map((d) => d.id);
  const dayCount = Math.max(1, trip.days.length - skippedDays.length);
  const kept = trip.days
    .filter((d) => !skippedDays.includes(d.id))
    .reduce((n, d) => n + d.stops.filter((s) => !isDropped(s.id, s.anchorId)).length, 0);
  const total = trip.days.reduce((n, d) => n + d.stops.length, 0);
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  const options: ForkOptions = {
    title,
    startDate,
    dropStopIds: [...dropped],
    dropDayIds: skippedDays,
    ...(anchor ? (keepAnchor ? { anchorDate, anchorTitle } : { dropAnchor: true }) : {}),
  };
  const datesOk = keeping ? isIsoDate(anchorDate) : isIsoDate(startDate);
  // What the new trip will look like, for its dates and any clash with the event.
  const preview = datesOk ? forkTrip(trip, 'preview', store.currentUserId, options) : undefined;
  const warnings = preview && keeping ? anchorWarnings(preview).filter((w) => w.kind !== 'outside') : [];

  const create = () => {
    if (keeping && !isIsoDate(anchorDate)) return setError('Enter your event’s date as YYYY-MM-DD, for example 2027-06-12.');
    if (!keeping && !isIsoDate(startDate)) return setError('Enter the start date as YYYY-MM-DD, for example 2027-05-08.');
    const newId = store.fork(trip, options);
    if (newId) router.replace({ pathname: '/trip/[id]', params: { id: newId } });
  };

  return (
    <Screen inTabs={false} title="Make it yours" subtitle={`Forked from “${trip.title}” by ${authorName}`}>
      <Stack.Screen options={{ title: 'Fork this trip' }} />

      <SectionTitle>Your trip</SectionTitle>
      <Card>
        <ThemedText type="smallBold">Name</ThemedText>
        <TextInput value={title} onChangeText={setTitle} style={inputStyle} accessibilityLabel="Trip name" />
        {keeping ? null : (
          <>
            <ThemedText type="smallBold">Start date</ThemedText>
            <TextInput
              value={startDate}
              onChangeText={setStartDate}
              placeholder="YYYY-MM-DD"
              autoCapitalize="none"
              style={inputStyle}
              accessibilityLabel="Start date"
            />
          </>
        )}
        <ThemedText type="small" themeColor="textSecondary">
          {preview
            ? `${preview.days.length} days, ${formatRange(preview.startDate, preview.endDate)}.${skippedDays.length ? ' Skipped days are taken out and the rest move up.' : ''}`
            : keeping
              ? 'The trip moves with your event’s date, so the plan stays in order.'
              : `Every day moves with it, so the plan stays in order.`}
        </ThemedText>
      </Card>

      {anchor ? (
        <>
          <SectionTitle>Built around</SectionTitle>
          <Card>
            <ThemedText type="smallBold">{`${anchorEmoji(anchor.kind)} ${anchor.title}`}</ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {`${eventDate(anchor.date)}${anchor.startTime ? ` at ${anchor.startTime}` : ''}${anchor.area ? ` · ${anchor.area}` : ''}. The trip was planned around this ${anchorLabel(anchor.kind).toLowerCase()}.`}
            </ThemedText>
            <View style={styles.choices}>
              <Choice label={`I have my own ${anchorLabel(anchor.kind).toLowerCase()}`} on={keepAnchor} onPress={() => setKeepAnchor(true)} />
              <Choice label="Plan without it" on={!keepAnchor} onPress={() => setKeepAnchor(false)} />
            </View>
            {keepAnchor ? (
              <>
                <ThemedText type="smallBold">{`Your ${anchorLabel(anchor.kind).toLowerCase()}’s date`}</ThemedText>
                <TextInput
                  value={anchorDate}
                  onChangeText={setAnchorDate}
                  placeholder="YYYY-MM-DD"
                  autoCapitalize="none"
                  style={inputStyle}
                  accessibilityLabel="Event date"
                />
                <ThemedText type="smallBold">Name it (optional)</ThemedText>
                <TextInput
                  value={anchorTitle}
                  onChangeText={setAnchorTitle}
                  placeholder={anchor.title}
                  style={inputStyle}
                  accessibilityLabel="Event name"
                />
                <ThemedText type="small" themeColor="textSecondary">
                  It stays locked on that date, and every other day keeps its place around it.
                </ThemedText>
                {warnings.map((w) => (
                  <ThemedText key={`${w.kind}-${w.stopId ?? ''}`} type="small" style={{ color: theme.warning }}>
                    {`⚠️ ${w.message}`}
                  </ThemedText>
                ))}
              </>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Its stops are left out and days with nothing else are skipped. Pick your start date above.
              </ThemedText>
            )}
          </Card>
        </>
      ) : null}

      <SectionTitle>{`Stops · keeping ${kept} of ${total}`}</SectionTitle>
      {trip.days.map((day, i) => (
        <Card key={day.id} style={styles.day}>
          <View style={styles.dayHead}>
            <ThemedText type="smallBold" themeColor="textSecondary" style={styles.flex}>{`Day ${i + 1}${day.title ? ` · ${day.title}` : ''}`}</ThemedText>
            {isEventDay(day.date) ? (
              <ThemedText type="small" themeColor="textSecondary">
                🔒 Event day
              </ThemedText>
            ) : (
              <Pressable accessibilityRole="button" onPress={() => toggleDay(day.id)} hitSlop={8}>
                <ThemedText type="small" themeColor="tint">
                  {skippedDays.includes(day.id) ? 'Keep day' : 'Skip day'}
                </ThemedText>
              </Pressable>
            )}
          </View>
          {day.stops.map((s) => {
            const dayOff = droppedDays.has(day.id) && !isEventDay(day.date);
            const fixed = !!anchor && s.anchorId === anchor.id;
            const keep = !dayOff && !isDropped(s.id, s.anchorId);
            return (
              <Pressable
                key={s.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: keep }}
                disabled={dayOff || fixed}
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
                  {fixed ? (keep ? '🔒 Event' : 'Left out') : keep ? 'Keep' : 'Skip'}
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

function Choice({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.choice, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : 'transparent' }]}>
      <ThemedText type="small" style={on ? { color: theme.tint } : undefined}>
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
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  choice: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, minHeight: 44, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.four },
  gapTop: { marginTop: Spacing.two },
});
