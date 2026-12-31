import { Redirect, router } from 'expo-router';
import { Pressable } from 'react-native';

import { Hero } from '@/components/hero';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TripCard } from '@/components/trip-card';
import { SectionTitle } from '@/components/ui';
import { useAuth } from '@/data/auth';
import { useTrips } from '@/data/trip-store';

/** Whether the app was opened at its home page, read once when it starts. */
const openedAtHome = typeof window === 'undefined' || !window.location?.pathname || window.location.pathname === '/';
let sentToDiscover = false;

export default function TripsScreen() {
  const { trips, currentUserId, loading, syncError, notice, dismissNotice } = useTrips();
  const mine = trips.filter((t) => t.members.some((m) => m.userId === currentUserId));
  const upcoming = mine.filter((t) => !t.publishedAt);
  const past = mine.filter((t) => t.publishedAt);
  const auth = useAuth();
  // A first-time visitor opening tripfork.app starts on Discover, among real trips, rather than on
  // the demo's sample plans. Only once per visit, and not for visitors who've made trips of their own.
  const ownTrips = mine.some((t) => !t.id.startsWith('t-'));
  if (!auth.loading && !auth.session && openedAtHome && !sentToDiscover && !ownTrips) {
    sentToDiscover = true;
    return <Redirect href="/discover" />;
  }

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
      <SectionTitle>Upcoming</SectionTitle>
      {loading ? (
        <ThemedText themeColor="textSecondary">Loading your trips…</ThemedText>
      ) : upcoming.length === 0 ? (
        <ThemedText themeColor="textSecondary">
          No trips yet. Plan one, fork one from Discover, or open an invite link from a friend.
        </ThemedText>
      ) : (
        upcoming.map((t) => <TripCard key={t.id} trip={t} />)
      )}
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
