/**
 * Costs on stops, days and trips, and the "Is this trip for me?" summary.
 * Every number says whether it's what the travelers paid or an estimate.
 */
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Card, Pill } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  audienceLabel,
  formatCost,
  formatTotal,
  parseAmount,
  sourceNote,
  type CostTotal,
  type StopPrice,
  type TripFit,
} from '@/lib/prices';
import type { CostEstimate, TripAudience } from '@/lib/types';

/** "≈ €15 per person · estimate" or "€60 each · what they paid". */
export function StopCostText({ price, paidBy }: { price?: StopPrice; paidBy?: string }) {
  if (!price) return null;
  const amount = formatCost(price.cost);
  const label =
    price.source === 'paid'
      ? `${amount}${amount === 'Free' ? '' : ' each'} · ${paidBy ? `what ${paidBy} paid` : 'paid'}`
      : `≈ ${amount}${amount === 'Free' ? '' : ' per person'} · estimate`;
  return (
    <ThemedText type="small" themeColor="textSecondary" accessibilityLabel={`Cost: ${label}`}>
      {label}
    </ThemedText>
  );
}

/** A day's total under its title: "About €80–95 per person". Nothing when no stop is priced. */
export function DayCostText({ total }: { total: CostTotal }) {
  const amount = formatTotal(total);
  if (!amount) return null;
  return (
    <ThemedText type="small" themeColor="textSecondary" style={styles.dayCost}>
      {`${total.estimated || total.travel ? 'About ' : ''}${amount} per person this day${total.travel ? ', getting around included' : ''}${total.unpriced ? ` · ${total.unpriced} not priced` : ''}`}
    </ThemedText>
  );
}

const AUDIENCES = Object.keys(audienceLabel) as TripAudience[];

/**
 * "Is this trip for me?": cost, pace, walking and who it suited, before
 * someone forks. `onEditSuited` lets the travelers pick who it suited.
 */
export function TripFitCard({
  fit,
  title = 'Is this trip for me?',
  onEditSuited,
  footer,
}: {
  fit: TripFit;
  title?: string;
  onEditSuited?: (list: TripAudience[]) => void;
  footer?: React.ReactNode;
}) {
  const [editing, setEditing] = useState(false);
  const cost = formatTotal(fit.cost);
  return (
    <Card style={styles.fit}>
      <ThemedText type="smallBold">{title}</ThemedText>
      <Row label="Cost" value={cost ? `${fit.cost.estimated || fit.cost.travel ? 'About ' : ''}${cost} per person` : 'Not priced yet'} note={cost ? sourceNote(fit.cost) : undefined} />
      <Row label="Pace" value={`${fit.pace} · about ${fit.stopsPerDay} things a day`} />
      <Row
        label="Walking"
        value={fit.walkKmPerDay > 0 ? `About ${fit.walkKmPerDay} km a day on foot` : 'Little walking'}
        note="Rough, from the distance between nearby stops"
      />
      {fit.suitedFor.length || onEditSuited ? (
        <View style={styles.row}>
          <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
            Good for
          </ThemedText>
          <View style={styles.value}>
            {editing && onEditSuited ? (
              <View style={styles.pills}>
                {AUDIENCES.map((a) => (
                  <Toggle
                    key={a}
                    label={audienceLabel[a]}
                    on={fit.suitedFor.includes(a)}
                    onPress={() =>
                      onEditSuited(fit.suitedFor.includes(a) ? fit.suitedFor.filter((x) => x !== a) : [...fit.suitedFor, a])
                    }
                  />
                ))}
              </View>
            ) : fit.suitedFor.length ? (
              <View style={styles.pills}>
                {fit.suitedFor.map((a) => (
                  <Pill key={a} label={audienceLabel[a]} />
                ))}
              </View>
            ) : (
              <ThemedText type="small" themeColor="textSecondary">
                Not said yet
              </ThemedText>
            )}
            {onEditSuited ? (
              <TextAction label={editing ? 'Done' : fit.suitedFor.length ? 'Edit who it’s good for' : '+ Say who it’s good for'} onPress={() => setEditing(!editing)} />
            ) : null}
          </View>
        </View>
      ) : null}
      {footer}
    </Card>
  );
}

function Row({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        {label}
      </ThemedText>
      <View style={styles.value}>
        <ThemedText type="small">{value}</ThemedText>
        {note ? (
          <ThemedText type="small" themeColor="textSecondary">
            {note}
          </ThemedText>
        ) : null}
      </View>
    </View>
  );
}

/** Type a stop's rough cost: one number or a range, per person or for the group. */
export function CostEditor({
  value,
  currency,
  onSave,
  onCancel,
}: {
  value?: CostEstimate;
  currency: string;
  onSave: (cost: CostEstimate | undefined) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const asText = (c?: number) => (c === undefined ? '' : String(c / 100));
  const [low, setLow] = useState(asText(value?.lowCents));
  const [high, setHigh] = useState(asText(value?.highCents));
  const [cur, setCur] = useState(value?.currency ?? currency);
  const [per, setPer] = useState<CostEstimate['per']>(value?.per ?? 'person');
  const [error, setError] = useState<string | null>(null);
  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  const save = () => {
    const lowCents = parseAmount(low);
    if (lowCents === undefined) return setError('Type a cost, like 15 or 15.50.');
    const highCents = high.trim() ? parseAmount(high) : undefined;
    if (high.trim() && (highCents === undefined || highCents < lowCents)) return setError('The “up to” amount should be a number above the first.');
    const code = cur.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return setError('Use a 3-letter currency code, like EUR or USD.');
    onSave({ lowCents, ...(highCents && highCents > lowCents ? { highCents } : {}), currency: code, per });
  };

  return (
    <View style={styles.editor}>
      <View style={styles.amounts}>
        <TextInput value={low} onChangeText={setLow} inputMode="decimal" placeholder="15" placeholderTextColor={theme.textSecondary} accessibilityLabel="Cost" style={[input, styles.amount]} />
        <ThemedText type="small" themeColor="textSecondary">
          up to
        </ThemedText>
        <TextInput value={high} onChangeText={setHigh} inputMode="decimal" placeholder="optional" placeholderTextColor={theme.textSecondary} accessibilityLabel="Up to" style={[input, styles.amount]} />
        <TextInput value={cur} onChangeText={setCur} autoCapitalize="characters" maxLength={3} accessibilityLabel="Currency" style={[input, styles.currency]} />
      </View>
      <View style={styles.pills}>
        <Toggle label="Per person" on={per === 'person'} onPress={() => setPer('person')} />
        <Toggle label="For the whole group" on={per === 'group'} onPress={() => setPer('group')} />
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        A rough estimate, shown to anyone who sees this trip once it’s published. What you really paid stays private unless you choose to share it.
      </ThemedText>
      {error ? (
        <ThemedText type="small" style={{ color: theme.warning }}>
          {error}
        </ThemedText>
      ) : null}
      <View style={styles.actions}>
        <TextAction label="Save" onPress={save} />
        {value ? <TextAction label="Remove" onPress={() => onSave(undefined)} /> : null}
        <TextAction label="Cancel" onPress={onCancel} />
      </View>
    </View>
  );
}

function Toggle({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: on }}
      onPress={onPress}
      style={[styles.toggle, { borderColor: on ? theme.tint : theme.border, backgroundColor: on ? theme.tintSoft : 'transparent' }]}>
      <ThemedText type="small" style={on ? { color: theme.tint } : undefined}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

export function TextAction({ label, onPress }: { label: string; onPress: () => void }) {
  const theme = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <ThemedText type="smallBold" style={{ color: theme.tint }}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fit: { marginTop: Spacing.three, gap: Spacing.two },
  row: { flexDirection: 'row', gap: Spacing.three },
  label: { width: 64 },
  value: { flex: 1, gap: 2 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  dayCost: { marginBottom: Spacing.two },
  editor: { gap: Spacing.two },
  amounts: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two, flexWrap: 'wrap' },
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  amount: { width: 96 },
  currency: { width: 72 },
  toggle: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 6, minHeight: 36, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.four },
});
