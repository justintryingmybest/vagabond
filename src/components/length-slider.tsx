/**
 * Trip length slider for forking. The original length sits in the middle:
 * left makes the trip shorter, right makes it longer. The two halves can
 * have different step sizes (a 12-day trip has 11 steps to the left and a
 * few to the right), so each half is spread over its own width.
 *
 * Works by dragging or tapping (touch and mouse), with the arrow, Page and
 * Home/End keys on the web, with the − and + buttons, and with VoiceOver and
 * TalkBack's adjust gestures.
 */
import { useRef, useState } from 'react';
import { type GestureResponderEvent, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

type Props = {
  /** Shortest it can go. */
  min: number;
  /** The original trip's length, in the middle. */
  original: number;
  /** Longest it can go. */
  max: number;
  value: number;
  onChange: (days: number) => void;
};

const THUMB = 28;

export function LengthSlider({ min, original, max, value, onChange }: Props) {
  const theme = useTheme();
  const [width, setWidth] = useState(0);
  const left = useRef(0);
  const clamp = (n: number) => Math.min(max, Math.max(min, Math.round(n)));
  const set = (n: number) => {
    const v = clamp(n);
    if (v !== value) onChange(v);
  };

  /** 0 to 1 along the track for a number of days. */
  const at = (v: number) =>
    v <= original ? (original > min ? 0.5 * ((v - min) / (original - min)) : 0.5) : 0.5 + 0.5 * ((v - original) / (max - original));
  /** Days for a spot along the track. */
  const daysAt = (f: number) =>
    f < 0.5 ? (original > min ? min + (f / 0.5) * (original - min) : original) : original + ((f - 0.5) / 0.5) * (max - original);

  const track = Math.max(1, width - THUMB);
  const fromPage = (pageX: number) => set(daysAt(Math.min(1, Math.max(0, (pageX - left.current - THUMB / 2) / track))));
  const grant = (e: GestureResponderEvent) => {
    // Where the track starts on the page, so dragging past its ends still works.
    left.current = e.nativeEvent.pageX - e.nativeEvent.locationX;
    fromPage(e.nativeEvent.pageX);
  };

  const diff = value - original;
  const text =
    diff === 0
      ? `${value} days, the original length`
      : `${value} day${value === 1 ? '' : 's'}, ${Math.abs(diff)} ${diff < 0 ? 'shorter' : 'longer'} than the original`;
  const pos = at(value);
  const mid = THUMB / 2 + 0.5 * track;
  const thumbX = THUMB / 2 + pos * track;

  return (
    <View style={styles.wrap}>
      <View style={styles.row}>
        <StepButton label="−" a11y="One day shorter" disabled={value <= min} onPress={() => set(value - 1)} />
        <View
          style={styles.flex}
          onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
          role="slider"
          accessibilityRole="adjustable"
          accessibilityLabel="Trip length"
          aria-valuemin={min}
          aria-valuemax={max}
          aria-valuenow={value}
          aria-valuetext={text}
          accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
          onAccessibilityAction={(e) => set(value + (e.nativeEvent.actionName === 'increment' ? 1 : -1))}
          focusable
          onKeyDown={(e) => {
            const k = e.nativeEvent.key;
            const step = k === 'ArrowRight' || k === 'ArrowUp' ? 1 : k === 'ArrowLeft' || k === 'ArrowDown' ? -1 : k === 'PageUp' ? 3 : k === 'PageDown' ? -3 : 0;
            if (step) set(value + step);
            else if (k === 'Home') set(min);
            else if (k === 'End') set(max);
            else return;
            (e as unknown as { preventDefault?: () => void }).preventDefault?.();
          }}
          onStartShouldSetResponder={() => true}
          onMoveShouldSetResponder={() => true}
          onResponderTerminationRequest={() => false}
          onResponderGrant={grant}
          onResponderMove={(e) => fromPage(e.nativeEvent.pageX)}>
          <View pointerEvents="none" style={styles.hit}>
            <View style={[styles.rail, { backgroundColor: theme.border, left: THUMB / 2, right: THUMB / 2 }]} />
            <View
              style={[
                styles.rail,
                { backgroundColor: theme.tint, left: Math.min(mid, thumbX), width: Math.abs(thumbX - mid) },
              ]}
            />
            <View style={[styles.mark, { left: mid - 1, backgroundColor: theme.textSecondary }]} />
            <View style={[styles.thumb, { left: thumbX - THUMB / 2, borderColor: theme.tint, backgroundColor: theme.background }]} />
          </View>
        </View>
        <StepButton label="+" a11y="One day longer" disabled={value >= max} onPress={() => set(value + 1)} />
      </View>
      <View style={styles.labels} pointerEvents="none">
        <ThemedText type="small" themeColor="textSecondary">{`${min} day${min === 1 ? '' : 's'}`}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{`${original} · original`}</ThemedText>
        <ThemedText type="small" themeColor="textSecondary">{`${max} days`}</ThemedText>
      </View>
    </View>
  );
}

function StepButton({ label, a11y, disabled, onPress }: { label: string; a11y: string; disabled: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[styles.step, { borderColor: theme.border, opacity: disabled ? 0.4 : 1 }]}>
      <ThemedText type="smallBold" themeColor="tint">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // No text selection while dragging with a mouse.
  wrap: { gap: Spacing.one, userSelect: 'none' },
  row: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1, borderRadius: 14 },
  hit: { height: 44, justifyContent: 'center' },
  rail: { position: 'absolute', height: 6, borderRadius: 3, top: 19 },
  mark: { position: 'absolute', width: 2, height: 16, top: 14, borderRadius: 1 },
  thumb: { position: 'absolute', width: THUMB, height: THUMB, borderRadius: THUMB / 2, borderWidth: 3, top: 8 },
  step: { width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  labels: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 52 },
});
