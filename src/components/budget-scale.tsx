/**
 * The $ to $$$ budget scale on the Plan tab. Three stops on a track: tap a
 * stop or drag along it. VoiceOver and TalkBack can adjust it, and on the
 * web the arrow keys move it once it has focus.
 */
import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { type Budget, BUDGET_NAME, BUDGETS, budgetRange, budgetSign } from '@/lib/budget';

const THUMB = 26;

export function BudgetScale({ value, onChange }: { value: Budget; onChange: (b: Budget) => void }) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const left = useRef(0);
  const set = (b: number) => {
    const v = Math.min(3, Math.max(1, Math.round(b))) as Budget;
    if (v !== value) onChange(v);
  };
  const track = Math.max(1, width - THUMB);
  const at = (b: Budget) => ((b - 1) / 2) * track;
  const fromPage = (pageX: number) => set(1 + 2 * Math.min(1, Math.max(0, (pageX - left.current - THUMB / 2) / track)));
  const grant = (e: GestureResponderEvent) => {
    left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
    fromPage(e.nativeEvent.pageX);
  };
  return (
    <View style={styles.wrap}>
      <View
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel="Budget"
        accessibilityValue={{ text: `${BUDGET_NAME[value]}, ${budgetRange(value)}` }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
        onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
        onStartShouldSetResponder={() => true}
        onMoveShouldSetResponder={() => true}
        onResponderTerminationRequest={() => false}
        onResponderGrant={grant}
        onResponderMove={(e) => fromPage(e.nativeEvent.pageX)}
        style={styles.hit}
        focusable
        onKeyDown={(e) => {
          const k = e.nativeEvent.key;
          const step = k === 'ArrowRight' || k === 'ArrowUp' ? 1 : k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : 0;
          if (!step) return;
          set(value + step);
          (e as unknown as { preventDefault?: () => void }).preventDefault?.();
        }}>
        <View style={[styles.rail, { backgroundColor: theme.border, left: THUMB / 2, right: THUMB / 2 }]} />
        <View style={[styles.rail, { backgroundColor: theme.tint, left: THUMB / 2, width: at(value) }]} />
        {BUDGETS.map((b) => (
          <View
            key={b}
            pointerEvents="none"
            style={[styles.tick, { left: at(b) + THUMB / 2 - 4, backgroundColor: b <= value ? theme.tint : theme.border }]}
          />
        ))}
        <View
          pointerEvents="none"
          style={[styles.thumb, { left: at(value), backgroundColor: theme.background, borderColor: theme.tint }]}
        />
      </View>
      <View style={styles.labels}>
        {BUDGETS.map((b) => (
          <Pressable
            key={b}
            accessibilityRole="button"
            accessibilityLabel={`${BUDGET_NAME[b]}, ${budgetRange(b)}`}
            accessibilityState={{ selected: b === value }}
            onPress={() => set(b)}
            style={[styles.label, b === 1 ? styles.start : b === 3 ? styles.end : styles.middle]}>
            <ThemedText type="smallBold" style={{ color: b === value ? theme.tint : theme.textSecondary }}>
              {budgetSign(b)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {BUDGET_NAME[b]}
            </ThemedText>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginTop: Spacing.two, maxWidth: 420 },
  hit: { height: THUMB + 8, justifyContent: 'center' },
  rail: { position: 'absolute', height: 4, borderRadius: 2 },
  tick: { position: 'absolute', width: 8, height: 8, borderRadius: 4 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 3 },
  labels: { flexDirection: 'row', justifyContent: 'space-between' },
  label: { flex: 1, paddingVertical: 2 },
  start: { alignItems: 'flex-start' },
  middle: { alignItems: 'center' },
  end: { alignItems: 'flex-end' },
});
