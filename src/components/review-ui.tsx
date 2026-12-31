/**
 * Travelers' own ratings of their stops. Drawn in the brand coral with the
 * traveler named, so they never look like the sample Google or Viator
 * ratings (amber "★ 4.6 (1,203)" in place-ui.tsx).
 */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { cleanNote, cleanReview, REVIEW_NOTE_MAX, starText, verdictLabel } from '@/lib/review';
import type { StopReview, StopVerdict } from '@/lib/types';

const takeName = (by: string) => (by === 'You' ? 'Your' : `${by}’s`);

/** A traveler's blurb about a day or the whole trip, with their name. */
export function Blurb({ text, by, origin }: { text?: string; by: string; origin?: boolean }) {
  const theme = useTheme();
  const t = cleanNote(text, 1000);
  if (!t) return null;
  return (
    <View style={styles.review}>
      <ThemedText type="small" themeColor="textSecondary">
        {origin ? `From ${by}’s original trip` : `${takeName(by)} note`}
      </ThemedText>
      <ThemedText type="small" style={[styles.note, { borderLeftColor: theme.tint }]}>
        {t}
      </ThemedText>
    </View>
  );
}

/** One text box for a blurb, with Save and Cancel. Saving empty text removes it. */
export function BlurbEditor({
  value,
  max,
  placeholder,
  onSave,
  onCancel,
}: {
  value?: string;
  max: number;
  placeholder: string;
  onSave: (text: string) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const [text, setText] = useState(value ?? '');
  return (
    <View style={styles.editor}>
      <TextInput
        value={text}
        onChangeText={setText}
        maxLength={max}
        multiline
        placeholder={placeholder}
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="Note"
        style={[styles.input, styles.multi, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {`${[...text].length}/${max} · Shown to anyone who sees this trip once it’s published.`}
      </ThemedText>
      <View style={styles.actions}>
        <TextAction label="Save" onPress={() => onSave(text)} />
        {value ? <TextAction label="Remove" onPress={() => onSave('')} /> : null}
        <TextAction label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

/** "Justin's take ★★★★☆ · Must do" and the note, quoted. Shows nothing for an unrated stop. */
export function TravelerReview({ review, by, origin }: { review?: StopReview; by: string; origin?: boolean }) {
  const theme = useTheme();
  const r = cleanReview(review);
  if (!r) return null;
  return (
    <View style={styles.review} accessibilityLabel={reviewA11y(r, by)}>
      <View style={styles.row}>
        <ThemedText type="small" themeColor="textSecondary">
          {origin ? `${takeName(by)} take, from the original` : `${takeName(by)} take`}
        </ThemedText>
        {r.stars ? (
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            {starText(r.stars)}
          </ThemedText>
        ) : null}
        {r.verdict ? <Pill tone={r.verdict === 'must' ? 'success' : 'neutral'} label={r.verdict === 'must' ? '✓ Must do' : verdictLabel(r.verdict)} /> : null}
      </View>
      {r.note ? (
        <ThemedText type="small" style={[styles.note, { borderLeftColor: theme.tint }]}>
          {`“${r.note}”`}
        </ThemedText>
      ) : null}
    </View>
  );
}

const reviewA11y = (r: StopReview, by: string) =>
  [by === 'You' ? 'Your rating' : `${by}’s rating`, r.stars ? `${r.stars} of 5 stars` : '', r.verdict ? verdictLabel(r.verdict) : '', r.note ?? '']
    .filter(Boolean)
    .join(', ');

/** Stars, must do or skippable, and a short note. Saves through onSave; onSave(undefined) clears the rating. */
export function ReviewEditor({
  value,
  onSave,
  onCancel,
}: {
  value?: StopReview;
  onSave: (r: StopReview | undefined) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const [stars, setStars] = useState(value?.stars);
  const [verdict, setVerdict] = useState<StopVerdict | undefined>(value?.verdict);
  const [note, setNote] = useState(value?.note ?? '');
  const pick = (v: StopVerdict) => setVerdict((cur) => (cur === v ? undefined : v));

  return (
    <View style={styles.editor}>
      <View style={styles.row} accessibilityRole="radiogroup" accessibilityLabel="Stars">
        {[1, 2, 3, 4, 5].map((n) => (
          <Pressable
            key={n}
            accessibilityRole="radio"
            accessibilityLabel={`${n} star${n > 1 ? 's' : ''}`}
            accessibilityState={{ checked: stars === n }}
            onPress={() => setStars((cur) => (cur === n ? undefined : n))}
            hitSlop={6}
            style={styles.star}>
            <ThemedText style={[styles.starText, { color: stars && n <= stars ? theme.tint : theme.border }]}>★</ThemedText>
          </Pressable>
        ))}
      </View>
      <View style={styles.row}>
        {(['must', 'skippable'] as const).map((v) => (
          <Pressable
            key={v}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: verdict === v }}
            onPress={() => pick(v)}
            style={[
              styles.chip,
              { borderColor: verdict === v ? theme.tint : theme.border, backgroundColor: verdict === v ? theme.tintSoft : 'transparent' },
            ]}>
            <ThemedText type="small" style={verdict === v ? { color: theme.tint } : undefined}>
              {verdictLabel(v)}
            </ThemedText>
          </Pressable>
        ))}
      </View>
      <TextInput
        value={note}
        onChangeText={setNote}
        maxLength={REVIEW_NOTE_MAX}
        multiline
        placeholder="Tips or context for people who fork this (optional)"
        placeholderTextColor={theme.textSecondary}
        accessibilityLabel="Note"
        style={[styles.input, styles.multi, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }]}
      />
      <ThemedText type="small" themeColor="textSecondary">
        {`${[...note].length}/${REVIEW_NOTE_MAX} · Shown to anyone who sees this trip once it’s published.`}
      </ThemedText>
      <View style={styles.actions}>
        <TextAction label="Save" onPress={() => onSave(cleanReview({ stars, verdict, note }))} />
        {value ? <TextAction label="Remove rating" onPress={() => onSave(undefined)} /> : null}
        <TextAction label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <ThemedText type="smallBold" themeColor="tint">
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  review: { gap: Spacing.one },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.two },
  note: { borderLeftWidth: 2, paddingLeft: Spacing.two, fontStyle: 'italic' },
  editor: { gap: Spacing.two },
  star: { minWidth: 36, minHeight: 36, alignItems: 'center', justifyContent: 'center' },
  starText: { fontSize: 26, lineHeight: 30 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, minHeight: 40, justifyContent: 'center' },
  multi: { minHeight: 64, textAlignVertical: 'top' },
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.four },
});
