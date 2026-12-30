import type { ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { VisitorBanner } from '@/components/visitor-banner';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Scrollable page with a large title, centered and width-capped on web. */
export function Screen({
  title,
  subtitle,
  children,
  hero,
  inTabs = true,
  safeTop = false,
  visitorBanner = inTabs,
}: {
  title?: string;
  subtitle?: string;
  children: ReactNode;
  /** Optional block shown above the title, such as a cover. */
  hero?: ReactNode;
  inTabs?: boolean;
  /** Keep clear of the notch on a screen with no header outside the tabs. */
  safeTop?: boolean;
  /** Show the "you're trying TripFork" strip to visitors who aren't signed in. On by default in tabs. */
  visitorBanner?: boolean;
}) {
  const theme = useTheme();
  // The web tab bar floats over the top of the page.
  const topPad = Platform.OS === 'web' && inTabs ? 84 : 0;
  return (
    <SafeAreaView
      edges={inTabs || safeTop ? ['top'] : []}
      style={[styles.fill, { backgroundColor: theme.background }]}>
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + Spacing.three, paddingBottom: BottomTabInset + Spacing.six },
        ]}>
        <View style={styles.inner}>
          {visitorBanner ? <VisitorBanner /> : null}
          {hero}
          {title ? (
            <ThemedText type="subtitle" style={styles.title}>
              {title}
            </ThemedText>
          ) : null}
          {subtitle ? (
            <ThemedText themeColor="textSecondary" style={styles.subtitle}>
              {subtitle}
            </ThemedText>
          ) : null}
          {children}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: Spacing.three + 4, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth },
  title: { fontSize: 34, lineHeight: 40, marginTop: Spacing.two },
  subtitle: { marginTop: Spacing.one, fontSize: 16, lineHeight: 23 },
});
