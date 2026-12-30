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
import { isIsoDate } from '@/lib/dates';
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
  const toggle = (stopId: string) =>
    setDropped((d) => {
      const next = new Set(d);
      if (next.has(stopId)) next.delete(stopId);
      else next.add(stopId);
      return next;
    });
  const total = trip.days.reduce((n, d) => n + d.stops.length, 0);
  const inputStyle = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  const create = () => {
    if (!isIsoDate(startDate)) return setError('Enter the start date as YYYY-MM-DD, for example 2027-05-08.');
    const newId = store.fork(trip, { title, startDate, dropStopIds: [...dropped] });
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
          Every day moves with it, so the {trip.days.length}-day plan stays in order.
        </ThemedText>
      </Card>

      <SectionTitle>{`Stops · keeping ${total - dropped.size} of ${total}`}</SectionTitle>
      {trip.days.map((day, i) => (
        <Card key={day.id} style={styles.day}>
          <ThemedText type="smallBold" themeColor="textSecondary">{`Day ${i + 1}${day.title ? ` · ${day.title}` : ''}`}</ThemedText>
          {day.stops.map((s) => {
            const keep = !dropped.has(s.id);
            return (
              <Pressable
                key={s.id}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: keep }}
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
                  {keep ? 'Keep' : 'Skip'}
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

const styles = StyleSheet.create({
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  day: { marginBottom: Spacing.two },
  stop: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minHeight: 44 },
  check: { width: 22, height: 22, borderRadius: 6, borderWidth: 2, alignItems: 'center', justifyContent: 'center' },
  tick: { color: '#fff', fontSize: 13, lineHeight: 16, fontWeight: 700 },
  flex: { flex: 1 },
  actions: { flexDirection: 'row', gap: Spacing.two, marginTop: Spacing.four },
  gapTop: { marginTop: Spacing.two },
});
