/** Shared UI pieces in TripFork's look: soft cards, filled pills, gradient buttons. */
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Brand, Radius, shadow, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export function Card({ style, ...props }: ViewProps) {
  const theme = useTheme();
  return (
    <View
      style={[
        styles.card,
        { backgroundColor: theme.backgroundElement, borderColor: theme.border },
        shadow(theme.shadow),
        style,
      ]}
      {...props}
    />
  );
}

export function SectionTitle({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <View style={styles.sectionRow}>
      <ThemedText type="heading" style={styles.sectionTitle}>
        {children}
      </ThemedText>
      {action}
    </View>
  );
}

type Tone = 'neutral' | 'tint' | 'success' | 'warning';

export function Pill({ label, tone = 'neutral' }: { label: string; tone?: Tone }) {
  const theme = useTheme();
  const color =
    tone === 'neutral' ? theme.textSecondary : tone === 'tint' ? theme.tint : theme[tone];
  const bg =
    tone === 'neutral'
      ? theme.background
      : tone === 'tint'
        ? theme.tintSoft
        : tone === 'success'
          ? theme.successSoft
          : theme.warningSoft;
  return (
    <View
      style={[
        styles.pill,
        { backgroundColor: bg, borderColor: tone === 'neutral' ? theme.border : bg },
      ]}>
      <ThemedText style={[styles.pillText, { color }]}>{label}</ThemedText>
    </View>
  );
}

/** The brand's sunset gradient as a background. */
export function Gradient({
  style,
  children,
  colors = Brand.gradient,
}: {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  colors?: readonly [string, string, ...string[]];
}) {
  return (
    <LinearGradient colors={colors} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={style}>
      {children}
    </LinearGradient>
  );
}

/** The TripFork app icon: a route that forks into two stops. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <Image
      source={require('@/assets/brand/logo-256.png')}
      style={{ width: size, height: size }}
      accessibilityLabel="TripFork"
    />
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
}) {
  const theme = useTheme();
  if (variant === 'primary') {
    return (
      <Pressable
        accessibilityRole="button"
        onPress={onPress}
        style={({ pressed }) => [styles.buttonWrap, { opacity: pressed ? 0.85 : 1 }]}>
        <Gradient style={[styles.button, styles.primary]}>
          <ThemedText type="smallBold" style={styles.primaryText}>
            {label}
          </ThemedText>
        </Gradient>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [
        styles.buttonWrap,
        styles.button,
        { backgroundColor: theme.tintSoft, opacity: pressed ? 0.75 : 1 },
      ]}>
      <ThemedText type="smallBold" style={{ color: theme.tint }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Radius.lg,
    padding: Spacing.three,
    gap: Spacing.two,
    borderWidth: StyleSheet.hairlineWidth,
  },
  sectionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    marginTop: Spacing.five,
    marginBottom: Spacing.three,
  },
  sectionTitle: { flexShrink: 1 },
  pill: {
    borderRadius: Radius.pill,
    borderWidth: 1,
    paddingHorizontal: 10,
    paddingVertical: 3,
    alignSelf: 'flex-start',
  },
  pillText: { fontSize: 12, lineHeight: 17, fontWeight: 700 },
  buttonWrap: { borderRadius: Radius.pill },
  button: {
    borderRadius: Radius.pill,
    paddingVertical: 12,
    paddingHorizontal: 20,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  primary: {},
  primaryText: { color: '#fff' },
});
