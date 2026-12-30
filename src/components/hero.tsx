/** Big gradient banner with the route mark faded into the corner. */
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Gradient } from '@/components/ui';
import { Brand, Radius, Spacing } from '@/constants/theme';

export function Hero({
  eyebrow,
  title,
  body,
  action,
  onAction,
  children,
}: {
  eyebrow?: string;
  title: string;
  body?: string;
  action?: string;
  onAction?: () => void;
  children?: ReactNode;
}) {
  return (
    <Gradient style={styles.hero}>
      <Image
        source={require('@/assets/images/splash-icon.png')}
        style={styles.watermark}
        accessible={false}
      />
      {eyebrow ? (
        <ThemedText type="smallBold" style={styles.eyebrow}>
          {eyebrow}
        </ThemedText>
      ) : null}
      <ThemedText type="subtitle" style={styles.title}>
        {title}
      </ThemedText>
      {body ? <ThemedText style={styles.body}>{body}</ThemedText> : null}
      {children}
      {action && onAction ? (
        <View style={styles.actionRow}>
          <Pressable
            accessibilityRole="button"
            onPress={onAction}
            style={({ pressed }) => [styles.action, { opacity: pressed ? 0.85 : 1 }]}>
            <ThemedText type="smallBold" style={{ color: Brand.pink }}>
              {action}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </Gradient>
  );
}

const styles = StyleSheet.create({
  hero: {
    borderRadius: Radius.xl,
    padding: Spacing.four,
    gap: Spacing.two,
    overflow: 'hidden',
    marginTop: Spacing.two,
  },
  watermark: {
    position: 'absolute',
    width: 220,
    height: 220,
    right: -50,
    bottom: -60,
    opacity: 0.18,
  },
  eyebrow: { color: 'rgba(255,255,255,0.9)' },
  title: { color: '#fff', fontSize: 30, lineHeight: 35, maxWidth: 420 },
  body: { color: 'rgba(255,255,255,0.92)', maxWidth: 440 },
  actionRow: { flexDirection: 'row', marginTop: Spacing.two },
  action: {
    backgroundColor: '#fff',
    borderRadius: Radius.pill,
    paddingHorizontal: 20,
    paddingVertical: 12,
    minHeight: 44,
    justifyContent: 'center',
  },
});
