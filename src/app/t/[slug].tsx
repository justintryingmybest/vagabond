/** Public trip page, tripfork.app/t/<slug>: where links from stories land. Anyone can look; forking asks for sign-in. */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { TripMap } from '@/components/map/trip-map';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePublicTrip } from '@/data/public-trip';
import { useTrips } from '@/data/trip-store';
import { dateRange, recapStats, routeStops } from '@/lib/recap';

export default function PublicTripScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const page = usePublicTrip(slug);
  const store = useTrips();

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
        <View style={styles.actions}>
          <Button label="Explore TripFork" onPress={() => router.replace('/')} />
        </View>
      </Screen>
    );
  }

  const { trip, author, forks } = page;
  const stats = recapStats(trip);
  const isOwner = trip.authorId === store.currentUserId;
  const route = routeStops(trip);

  return (
    <Screen
      inTabs={false}
      title={`${trip.coverEmoji} ${trip.title}`}
      subtitle={`by @${author.handle} · ${dateRange(trip.startDate, trip.endDate)}`}>
      <Stack.Screen options={{ title: trip.destination }} />

      <View style={styles.pills}>
        <Pill tone="tint" label={forks === 1 ? 'Forked once' : `Forked ${forks} times`} />
        <Pill label={`${stats.days} days`} />
        <Pill label={`${stats.stops} stops`} />
        {stats.km > 0 ? <Pill label={`${stats.km.toLocaleString('en-US')} km`} /> : null}
      </View>

      <View style={styles.actions}>
        <Button label="Fork this trip" onPress={() => router.push({ pathname: '/fork/[id]', params: { id: slug } })} />
        {isOwner ? (
          <Button
            variant="secondary"
            label="Share recap"
            onPress={() => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })}
          />
        ) : null}
      </View>
      <ThemedText type="small" themeColor="textSecondary" style={styles.gapTop}>
        Forking copies the plan into your own trip, so you can change dates and stops.
      </ThemedText>

      {route.length ? (
        <View style={styles.map}>
          <TripMap
            height={240}
            showRoute
            markers={route.map((s, n) => ({ id: s.id, location: s.location, label: String(n + 1), title: s.title }))}
          />
        </View>
      ) : null}

      {trip.days.map((day, i) => (
        <View key={day.id}>
          <SectionTitle>{`Day ${i + 1}${day.title ? ` · ${day.title}` : ''}`}</SectionTitle>
          <Card>
            {day.stops.map((s) => (
              <View key={s.id} style={styles.stop}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.time}>
                  {s.startTime ?? ''}
                </ThemedText>
                <ThemedText type="small" style={styles.flex}>
                  {s.title}
                </ThemedText>
              </View>
            ))}
          </Card>
        </View>
      ))}
    </Screen>
  );
}

const styles = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  gapTop: { marginTop: Spacing.two },
  map: { marginTop: Spacing.three, borderRadius: 14, overflow: 'hidden' },
  stop: { flexDirection: 'row', gap: Spacing.two },
  time: { width: 52 },
  flex: { flex: 1 },
});
