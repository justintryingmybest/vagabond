/**
 * A traveler's public profile, tripfork.app/u/<handle>: their name, bio, the
 * trips they published and how many people follow them. Works signed out.
 * Never shows email, preferences, unpublished trips, or who they follow.
 */
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';

import { Screen } from '@/components/screen';
import { Avatar, FollowButton } from '@/components/social-ui';
import { ThemedText } from '@/components/themed-text';
import { TripCard } from '@/components/trip-card';
import { Button, Card, Pill, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTravelerProfile } from '@/data/social';
import { useTrips } from '@/data/trip-store';
import { COUNTRIES } from '@/lib/passport';
import { followerLabel, travelerStats } from '@/lib/social';

export default function TravelerScreen() {
  const { handle } = useLocalSearchParams<{ handle: string }>();
  const profile = useTravelerProfile(handle);
  const store = useTrips();

  if (profile.state === 'loading') {
    return (
      <Screen inTabs={false} title="Loading…">
        <ActivityIndicator />
      </Screen>
    );
  }
  if (profile.state === 'missing') {
    return (
      <Screen inTabs={false} title="Traveler not found">
        <Stack.Screen options={{ title: 'Traveler' }} />
        <ThemedText themeColor="textSecondary">
          This traveler hasn’t published a trip yet, or their username has changed.
        </ThemedText>
        <View style={styles.actions}>
          <Button label="Explore trips" onPress={() => router.replace('/discover')} />
        </View>
      </Screen>
    );
  }

  const mine = profile.id === store.currentUserId;
  const stats = travelerStats(profile.trips);
  const author = { name: profile.name, handle: profile.handle };

  return (
    <Screen inTabs={false}>
      <Stack.Screen options={{ title: mine ? 'Your profile' : profile.name }} />
      <Card style={styles.head}>
        <View style={styles.headRow}>
          <Avatar name={profile.name} size={64} />
          <View style={styles.flex}>
            <ThemedText type="subtitle" style={styles.name} numberOfLines={2}>
              {profile.name}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">{`@${profile.handle}`}</ThemedText>
          </View>
          {mine ? null : <FollowButton travelerId={profile.id} name={profile.name} />}
        </View>
        {profile.bio ? <ThemedText>{profile.bio}</ThemedText> : null}
        <View style={styles.stats}>
          <Stat value={stats.trips} label={stats.trips === 1 ? 'trip' : 'trips'} />
          <Stat value={stats.countries.length} label={stats.countries.length === 1 ? 'country' : 'countries'} />
          {profile.followers !== undefined ? (
            <Stat value={profile.followers} label={followerLabel(profile.followers).replace(/^[\d,]+ /, '')} />
          ) : null}
          <Stat value={profile.forks} label={profile.forks === 1 ? 'fork' : 'forks'} />
        </View>
        {stats.countries.length || stats.into.length ? (
          <View style={styles.pills}>
            {stats.countries.map((c) => (
              <Pill key={c} label={`${COUNTRIES[c]?.flag ?? ''} ${c}`.trim()} />
            ))}
            {stats.into.map((i) => (
              <Pill key={i} tone="tint" label={`Into ${i}`} />
            ))}
          </View>
        ) : null}
        {mine ? (
          <ThemedText type="small" themeColor="textSecondary">
            This is what other travelers see: your name, username, bio and published trips. Your email,
            preferences, other trips and who you follow stay private.
          </ThemedText>
        ) : null}
        {mine ? <Button variant="secondary" label="Edit name and bio" onPress={() => router.push('/profile')} /> : null}
      </Card>

      <SectionTitle>{mine ? 'Your published trips' : 'Published trips'}</SectionTitle>
      {profile.trips.length === 0 ? (
        <ThemedText themeColor="textSecondary">
          {mine ? 'Publish a trip after you take it and it shows up here.' : 'No published trips yet.'}
        </ThemedText>
      ) : (
        profile.trips.map((t) => <TripCard key={t.id} trip={t} author={author} />)
      )}
    </Screen>
  );
}

function Stat({ value, label }: { value: number; label: string }) {
  return (
    <View style={styles.stat}>
      <ThemedText style={styles.statValue}>{value.toLocaleString('en-US')}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {label}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  head: { marginTop: Spacing.two, gap: Spacing.three },
  headRow: { flexDirection: 'row', alignItems: 'center', gap: Spacing.three },
  name: { fontSize: 26, lineHeight: 31 },
  stats: { flexDirection: 'row', justifyContent: 'space-between' },
  stat: { alignItems: 'center', flex: 1 },
  statValue: { fontSize: 22, lineHeight: 28, fontWeight: 700, fontVariant: ['tabular-nums'] },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  actions: { marginTop: Spacing.three },
});
