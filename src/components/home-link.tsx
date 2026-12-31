/**
 * Header button for pages people open straight from a link (a shared trip, a
 * fork link): with nothing to go back to, it takes them into the app instead.
 */
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { LogoMark } from '@/components/ui';
import { Spacing } from '@/constants/theme';

export function HomeLink() {
  return (
    <Pressable
      accessibilityRole="link"
      accessibilityLabel="Explore more trips on TripFork"
      onPress={() => router.replace('/discover')}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.6 }]}>
      <LogoMark size={26} />
      <ThemedText type="smallBold">TripFork</ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, paddingHorizontal: Spacing.three },
});
