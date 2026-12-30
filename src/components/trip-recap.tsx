/**
 * The recap at the top of a published trip. The video and story card are
 * drawn on the website for now (trip-recap.web.tsx); the iPhone app shows the
 * fork prompt and a link to the composer until it can draw them natively.
 */
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import type { Trip } from '@/lib/types';

export type TripRecapProps = {
  trip: Trip;
  /** The trip author's handle, credited on the recap. */
  handle: string;
  /** owner edits it, member can share it, visitor is asked to fork. */
  role: 'owner' | 'member' | 'visitor';
};

export function TripRecap({ trip, handle, role }: TripRecapProps) {
  if (role === 'member') return null;
  return (
    <Card style={styles.card}>
      <ThemedText type="caption" themeColor="textSecondary">{`TRIP BY @${handle.toUpperCase()}`}</ThemedText>
      <ThemedText type="heading">{role === 'owner' ? 'Your trip’s recap' : 'Fork this trip and make your own'}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {role === 'owner'
          ? 'Choose its photos and which version plays for visitors.'
          : 'Change the dates and stops, then share a recap of your own.'}
      </ThemedText>
      <View style={styles.buttons}>
        {role === 'owner' ? (
          <Button label="Edit recap" onPress={() => router.push({ pathname: '/recap/[id]', params: { id: trip.id } })} />
        ) : (
          <Button label="Fork this trip" onPress={() => router.push({ pathname: '/fork/[id]', params: { id: trip.slug ?? trip.id } })} />
        )}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { marginTop: Spacing.three, gap: Spacing.two },
  buttons: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
});
