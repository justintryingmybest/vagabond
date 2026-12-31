import { createContext, useCallback, useContext, useRef, type ComponentRef, type ReactNode } from 'react';
import { Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { VisitorBanner } from '@/components/visitor-banner';
import { BottomTabInset, MaxContentWidth, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

/** Pages this wide (web on a laptop) show a screen's `aside` beside the content instead of not at all. */
const WIDE = 1100;
const ASIDE_WIDTH = 440;

/** True when a screen's `aside` is showing beside the content. */
export function useWideLayout() {
  const { width } = useWindowDimensions();
  return Platform.OS === 'web' && width >= WIDE;
}

export type ViewRef = ComponentRef<typeof View>;
type ScrollTo = (node: ViewRef | null, offset?: number) => void;
const ScrollCtx = createContext<ScrollTo>(() => {});
/** Scrolls the page so the given view sits near the top. */
export const useScrollTo = () => useContext(ScrollCtx);

/** Scrollable page with a large title, centered and width-capped on web. */
export function Screen({
  title,
  subtitle,
  children,
  hero,
  inTabs = true,
  safeTop = false,
  visitorBanner = inTabs,
  aside,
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
  /** Shown in a column that stays in view beside the content on wide web pages, such as a map. Hidden elsewhere. */
  aside?: ReactNode;
}) {
  const theme = useTheme();
  const wide = useWideLayout() && !!aside;
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const scrollTo = useCallback<ScrollTo>((node, offset = 16) => {
    if (!node) return;
    if (Platform.OS === 'web') {
      const el = node as unknown as HTMLElement;
      el.style.scrollMarginTop = `${offset}px`;
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      return;
    }
    const inner = scroll.current?.getInnerViewRef();
    if (!inner) return;
    node.measureLayout(inner, (_x: number, y: number) => scroll.current?.scrollTo({ y: Math.max(0, y - offset), animated: true }));
  }, []);
  // The web tab bar floats over the top of the page.
  const topPad = Platform.OS === 'web' && inTabs ? 84 : 0;
  return (
    <SafeAreaView
      edges={inTabs || safeTop ? ['top'] : []}
      style={[styles.fill, { backgroundColor: theme.background }]}>
      <ScrollCtx.Provider value={scrollTo}>
      <ScrollView
        ref={scroll}
        contentContainerStyle={[
          styles.content,
          { paddingTop: topPad + Spacing.three, paddingBottom: BottomTabInset + Spacing.six },
        ]}>
        <View style={wide ? styles.row : styles.fullWidth}>
        <View style={[styles.inner, wide && styles.innerWide]}>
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
        {wide ? <View style={styles.aside}>{aside}</View> : null}
        </View>
      </ScrollView>
      </ScrollCtx.Provider>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  content: { paddingHorizontal: Spacing.three + 4, alignItems: 'center' },
  inner: { width: '100%', maxWidth: MaxContentWidth },
  innerWide: { flex: 1, minWidth: 0 },
  fullWidth: { width: '100%', alignItems: 'center' },
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.four,
    width: '100%',
    maxWidth: MaxContentWidth + ASIDE_WIDTH + Spacing.four,
  },
  aside: {
    width: ASIDE_WIDTH,
    flexShrink: 0,
    // Web only: keeps the column in view while the page scrolls.
    position: 'sticky' as 'relative',
    top: Spacing.three,
  },
  title: { fontSize: 34, lineHeight: 40, marginTop: Spacing.two },
  subtitle: { marginTop: Spacing.one, fontSize: 16, lineHeight: 23 },
});
