/**
 * Draft pieces of the trip page: the "Draft" status card at the top, the
 * "Ready to publish?" checklist with its confirm step, and the way back to
 * drafts for a published trip.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { tripLink } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { canPublish, editedAgo, readiness } from '@/lib/draft';
import { makeSlug } from '@/lib/trip-ops';
import type { Trip } from '@/lib/types';

/** Top of a draft: who can see it and where it's saved. */
export function DraftStatus({
  trip,
  cloud,
  sample,
  onSignUp,
}: {
  trip: Trip;
  cloud: boolean;
  sample: boolean;
  onSignUp?: () => void;
}) {
  const theme = useTheme();
  if (sample) {
    return (
      <Card style={styles.card}>
        <View style={styles.row}>
          <Pill label="Sample" />
          <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
            A made-up trip to try things on. Vote, skip stops or rate them; nothing here is saved.
          </ThemedText>
        </View>
      </Card>
    );
  }
  const others = trip.members.length - 1;
  const edited = editedAgo(trip.editedAt);
  const who = others > 0 ? `you and ${others} co-traveler${others > 1 ? 's' : ''}` : 'you';
  return (
    <Card style={styles.card}>
      <View style={styles.row}>
        <Pill label="✎ Draft" />
        <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
          {`Only ${who} can see this until it’s published. `}
          {cloud
            ? `Changes save to your account as you go${edited ? ` (last ${edited})` : ''}.`
            : 'Saved on this device for now.'}
        </ThemedText>
      </View>
      {!cloud && onSignUp ? (
        <Pressable accessibilityRole="button" onPress={onSignUp} hitSlop={8}>
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            Sign up to keep it and plan it with friends
          </ThemedText>
        </Pressable>
      ) : null}
    </Card>
  );
}

/** What's left before publishing, then a confirm step that says what goes public. */
export function PublishCard({ trip, onPublish }: { trip: Trip; onPublish: () => void }) {
  const theme = useTheme();
  const [confirming, setConfirming] = useState(false);
  const items = readiness(trip);
  const ok = canPublish(items);
  const left = items.filter((i) => !i.done).length;

  return (
    <Card style={styles.card}>
      <ThemedText type="smallBold">{left === 0 ? 'Ready to publish' : 'Before you publish'}</ThemedText>
      {items.map((i) => (
        <View key={i.key} style={styles.item}>
          <ThemedText type="small" style={{ color: i.done ? theme.success : theme.textSecondary }}>
            {i.done ? '✓' : '○'}
          </ThemedText>
          <View style={styles.flex}>
            <ThemedText type="small">
              {i.label}
              {!i.done && !i.required ? <ThemedText type="small" themeColor="textSecondary">{' · optional'}</ThemedText> : null}
            </ThemedText>
            {!i.done ? (
              <ThemedText type="caption" themeColor="textSecondary">
                {i.hint}
              </ThemedText>
            ) : null}
          </View>
        </View>
      ))}
      {confirming ? (
        <View style={styles.confirm}>
          <ThemedText type="small">
            {`Publishing puts “${trip.title}” on Discover and at ${tripLink({ id: trip.id, slug: trip.slug ?? makeSlug(trip.title, trip.id) })}, where anyone can view and fork it. Booking codes, prices, owners, votes, cost splits and where you live stay private. You can move it back to drafts later.`}
          </ThemedText>
          <View style={styles.buttons}>
            <Button
              label="Publish"
              onPress={() => {
                setConfirming(false);
                onPublish();
              }}
            />
            <Button variant="secondary" label="Not yet" onPress={() => setConfirming(false)} />
          </View>
        </View>
      ) : ok ? (
        <View style={styles.buttons}>
          <Button variant={left === 0 ? 'primary' : 'secondary'} label={left === 0 ? 'Publish trip' : 'Publish anyway'} onPress={() => setConfirming(true)} />
        </View>
      ) : (
        <ThemedText type="caption" themeColor="textSecondary">
          Publishing opens once every day has at least one stop.
        </ThemedText>
      )}
    </Card>
  );
}

/** For the author of a published trip: take it down and keep working on it. */
export function BackToDrafts({ onConfirm }: { onConfirm: () => void }) {
  const theme = useTheme();
  const [asking, setAsking] = useState(false);
  if (!asking) {
    return (
      <Pressable accessibilityRole="button" onPress={() => setAsking(true)} hitSlop={8} style={styles.gapTop}>
        <ThemedText type="smallBold" style={{ color: theme.tint }}>
          Move back to drafts
        </ThemedText>
      </Pressable>
    );
  }
  return (
    <Card style={styles.card}>
      <ThemedText type="small">
        It leaves Discover and its public link stops working until you publish again. Forks people already made stay
        theirs.
      </ThemedText>
      <View style={styles.buttons}>
        <Button
          label="Move to drafts"
          onPress={() => {
            setAsking(false);
            onConfirm();
          }}
        />
        <Button variant="secondary" label="Keep it published" onPress={() => setAsking(false)} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, marginTop: Spacing.three },
  row: { flexDirection: 'row', gap: Spacing.two, alignItems: 'center' },
  item: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  flex: { flex: 1 },
  confirm: { gap: Spacing.two, marginTop: Spacing.one },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two, marginTop: Spacing.one },
  gapTop: { marginTop: Spacing.three },
});
