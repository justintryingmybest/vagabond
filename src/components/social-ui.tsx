/** Follow and "Want to go" buttons, and the traveler line that leads to their profile. */
import { Link } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Gradient } from '@/components/ui';
import { Radius, Spacing } from '@/constants/theme';
import { useAuthorHandle, useSocial, type Author } from '@/data/social';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import type { Trip } from '@/lib/types';

/** A round initial, so a traveler line has a face before profile photos exist. */
export function Avatar({ name, size = 40 }: { name: string; size?: number }) {
  const initial = (name.trim()[0] ?? '?').toUpperCase();
  return (
    <Gradient style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
      <ThemedText style={[styles.avatarText, { fontSize: size * 0.42, lineHeight: size * 0.5 }]}>{initial}</ThemedText>
    </Gradient>
  );
}

function Toggle({ on, onLabel, offLabel, a11y, onPress }: { on: boolean; onLabel: string; offLabel: string; a11y: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ selected: on }}
      onPress={onPress}
      hitSlop={6}
      style={({ pressed }) => [
        styles.toggle,
        on
          ? { backgroundColor: theme.background, borderColor: theme.border }
          : { backgroundColor: theme.tintSoft, borderColor: theme.tintSoft },
        { opacity: pressed ? 0.75 : 1 },
      ]}>
      <ThemedText type="smallBold" style={{ color: on ? theme.textSecondary : theme.tint }}>
        {on ? onLabel : offLabel}
      </ThemedText>
    </Pressable>
  );
}

export function FollowButton({ travelerId, name }: { travelerId: string; name: string }) {
  const social = useSocial();
  const { currentUserId } = useTrips();
  if (travelerId === currentUserId) return null;
  const on = social.isFollowing(travelerId);
  return (
    <Toggle
      on={on}
      onLabel="Following ✓"
      offLabel="+ Follow"
      a11y={on ? `Unfollow ${name}` : `Follow ${name}`}
      onPress={() => social.toggleFollow(travelerId)}
    />
  );
}

export function SaveButton({ trip }: { trip: Pick<Trip, 'id' | 'title'> }) {
  const social = useSocial();
  const on = social.isSaved(trip.id);
  return (
    <Toggle
      on={on}
      onLabel="♥ Saved"
      offLabel="♡ Want to go"
      a11y={on ? `Remove ${trip.title} from Want to go` : `Save ${trip.title} to Want to go`}
      onPress={() => social.toggleSave(trip.id)}
    />
  );
}

/** "by Name" that opens the traveler's profile, or plain text when they have none. */
export function AuthorName({ trip, author, prefix = 'by ' }: { trip: Trip; author?: Author; prefix?: string }) {
  const { userName } = useTrips();
  const handle = useAuthorHandle(trip, author);
  const name = author?.name ?? userName(trip.authorId);
  if (!handle) return <ThemedText type="small" themeColor="textSecondary">{`${prefix}${name}`}</ThemedText>;
  return (
    <Link href={{ pathname: '/u/[handle]', params: { handle } }} asChild>
      <Pressable accessibilityRole="link" accessibilityLabel={`${name}’s profile`} hitSlop={6}>
        <ThemedText type="small" themeColor="textSecondary">
          {prefix}
          <ThemedText type="smallBold" themeColor="tint">
            {name}
          </ThemedText>
        </ThemedText>
      </Pressable>
    </Link>
  );
}

/**
 * Who took this trip, with Follow, and Want to go for the trip. On trip pages
 * of other people's published trips.
 */
export function TravelerRow({ trip, author }: { trip: Trip; author?: Author }) {
  const store = useTrips();
  const social = useSocial();
  const handle = useAuthorHandle(trip, author);
  const name = author?.name ?? store.userName(trip.authorId);
  const mine = trip.authorId === store.currentUserId;
  const who = (
    <View style={styles.who}>
      <Avatar name={name} />
      <View style={styles.flex}>
        <ThemedText type="smallBold" numberOfLines={1}>
          {name}
        </ThemedText>
        {handle ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {`@${handle}`}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
  return (
    <View style={styles.row}>
      {handle ? (
        <Link href={{ pathname: '/u/[handle]', params: { handle } }} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`${name}’s profile`} style={styles.flex}>
            {who}
          </Pressable>
        </Link>
      ) : (
        <View style={styles.flex}>{who}</View>
      )}
      <View style={styles.buttons}>
        {mine ? null : <FollowButton travelerId={trip.authorId} name={name} />}
        {mine ? null : <SaveButton trip={trip} />}
      </View>
      {social.error ? (
        <Pressable onPress={social.clearError} accessibilityHint="Dismiss" style={styles.full}>
          <ThemedText type="small" themeColor="warning">{`${social.error} ✕`}</ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1, minWidth: 0 },
  full: { width: '100%' },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: '#fff', fontWeight: '800' },
  toggle: {
    borderRadius: Radius.pill,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.three },
  who: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, minWidth: 180 },
  buttons: { flexDirection: 'row', gap: Spacing.two, flexWrap: 'wrap' },
});
