import { router } from 'expo-router';
import { Pressable } from 'react-native';

import { Hero } from '@/components/hero';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TripCard } from '@/components/trip-card';
import { SectionTitle } from '@/components/ui';
import { isSampleTrip, useTrips } from '@/data/trip-store';
import { sortDrafts } from '@/lib/draft';

export default function TripsScreen() {
  const { trips, currentUserId, loading, syncError, notice, dismissNotice, cloud } = useTrips();
  const all = trips.filter((t) => t.members.some((m) => m.userId === currentUserId));
  // Visitors get a sample trip to try things on; it isn't theirs, so it gets its own section.
  const samples = cloud ? [] : all.filter((t) => isSampleTrip(t.id));
  const mine = all.filter((t) => !samples.includes(t));
  const [latest, ...drafts] = sortDrafts(mine);
  const past = mine.filter((t) => t.publishedAt);

  return (
    <Screen title="Trips">
      <Hero
        eyebrow="Where to next?"
        title="Plan it together. Share it after."
        body="Build a trip with your group, book what you need, then post the recap for friends to fork."
        action="Plan a trip"
        onAction={() => router.push('/plan')}
      />
      {notice ? (
        <Pressable accessibilityRole="button" accessibilityHint="Dismiss" onPress={dismissNotice}>
          <ThemedText type="small" themeColor="success" style={{ marginTop: 8 }}>
            {`${notice} ✕`}
          </ThemedText>
        </Pressable>
      ) : null}
      {syncError ? (
        <ThemedText type="small" themeColor="warning">
          {syncError}
        </ThemedText>
      ) : null}
      {loading ? (
        <>
          <SectionTitle>Drafts</SectionTitle>
          <ThemedText themeColor="textSecondary">Loading your trips…</ThemedText>
        </>
      ) : !latest ? (
        <>
          <SectionTitle>Drafts</SectionTitle>
          <ThemedText themeColor="textSecondary">
            No trips yet. Plan one, fork one from Discover, or open an invite link from a friend. Trips stay drafts,
            seen only by you and your co-travelers, until you publish them.
          </ThemedText>
        </>
      ) : (
        <>
          <SectionTitle>Pick up where you left off</SectionTitle>
          <TripCard trip={latest} />
          {drafts.length > 0 ? (
            <>
              <SectionTitle>Drafts</SectionTitle>
              <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 8 }}>
                Only you and your co-travelers can see these until you publish.
              </ThemedText>
              {drafts.map((t) => (
                <TripCard key={t.id} trip={t} />
              ))}
            </>
          ) : null}
        </>
      )}
      {samples.length > 0 ? (
        <>
          <SectionTitle>Sample trip to try</SectionTitle>
          <ThemedText type="small" themeColor="textSecondary" style={{ marginBottom: 8 }}>
            A made-up trip with friends, so you can see how planning together works. Changes to it aren’t saved.
          </ThemedText>
          {samples.map((t) => (
            <TripCard key={t.id} trip={t} />
          ))}
        </>
      ) : null}
      {past.length > 0 ? (
        <>
          <SectionTitle>Published</SectionTitle>
          {past.map((t) => (
            <TripCard key={t.id} trip={t} />
          ))}
        </>
      ) : null}
    </Screen>
  );
}
