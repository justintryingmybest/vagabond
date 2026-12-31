/** "From travelers you follow" for Discover, and "Want to go" for Trips. */
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { TripCard } from '@/components/trip-card';
import { Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { usePublicTrip } from '@/data/public-trip';
import { useSocial } from '@/data/social';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { isAccountId } from '@/lib/social';

export function FollowingFeed() {
  const social = useSocial();
  if (!social.following.length) {
    return (
      <>
        <SectionTitle>From travelers you follow</SectionTitle>
        <Card style={styles.hint}>
          <ThemedText type="small" themeColor="textSecondary">
            Tap a traveler’s name on any trip, then Follow. Their new trips show up here.
          </ThemedText>
        </Card>
      </>
    );
  }
  return (
    <>
      <SectionTitle>From travelers you follow</SectionTitle>
      {social.feed.length === 0 ? (
        <ThemedText themeColor="textSecondary" style={styles.empty}>
          No trips from them yet. New ones show up here as soon as they’re published.
        </ThemedText>
      ) : (
        social.feed.slice(0, 6).map(({ trip, author }) => <TripCard key={trip.id} trip={trip} author={author} showAuthor />)
      )}
    </>
  );
}

export function WantToGo() {
  const social = useSocial();
  const store = useTrips();
  const theme = useTheme();
  return (
    <>
      <SectionTitle>Want to go</SectionTitle>
      {social.saved.length === 0 ? (
        <Card style={styles.hint}>
          <ThemedText type="small" themeColor="textSecondary">
            Tap ♡ Want to go on any trip to keep it here for later.
          </ThemedText>
          <Pressable accessibilityRole="link" onPress={() => router.push('/discover')}>
            <ThemedText type="smallBold" style={{ color: theme.tint }}>
              Find trips in Discover
            </ThemedText>
          </Pressable>
        </Card>
      ) : (
        social.saved.map((id) => {
          const local = store.getTrip(id);
          if (local) return <TripCard key={id} trip={local} showAuthor />;
          const remote = social.savedRemote[id];
          if (remote) return <TripCard key={id} trip={remote.trip} author={remote.author} />;
          // Saved before signing in, from a shared link: load it the way its public page does.
          return isAccountId(id) && !store.cloud ? <LinkedTrip key={id} id={id} /> : null;
        })
      )}
    </>
  );
}

function LinkedTrip({ id }: { id: string }) {
  const page = usePublicTrip(id);
  if (page.state !== 'ready') return null;
  return <TripCard trip={page.trip} author={page.author} />;
}

const styles = StyleSheet.create({
  hint: { marginBottom: Spacing.three },
  empty: { marginBottom: Spacing.three },
});
