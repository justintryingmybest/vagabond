import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { TripCard } from '@/components/trip-card';
import { SectionTitle } from '@/components/ui';
import { useTrips } from '@/data/trip-store';

export default function TripsScreen() {
  const { trips, currentUserId, loading, syncError } = useTrips();
  const mine = trips.filter((t) => t.members.some((m) => m.userId === currentUserId));
  const upcoming = mine.filter((t) => !t.publishedAt);
  const past = mine.filter((t) => t.publishedAt);

  return (
    <Screen title="Trips" subtitle="Plan with your group, then share the trip when you're back.">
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
