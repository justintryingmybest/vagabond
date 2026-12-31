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
import { rateNote } from '@/lib/fx';
import {
  audienceLabel,
  categoryLabel,
  formatCost,
  formatTotal,
  formatTotalPart,
  parseAmount,
  parseDuration,
  type CostCategory,
  type CostTotal,
  type StopFacts,
  type TripFit,
} from '@/lib/prices';
import { formatMinutes } from '@/lib/travel';
import type { CostEstimate, TripAudience } from '@/lib/types';

/**
 * A stop's own time and price, together on one quiet line under its title:
 * "1 h 30 min · ≈ €15–30 per person". Says when a time is TripFork's
 * estimate, and whose price a paid one is.
 */
export function StopMeta({ facts, paidBy }: { facts: StopFacts; paidBy?: string }) {
  const parts: string[] = [];
  if (facts.minutes) parts.push(`${facts.minutesFrom === 'estimate' ? 'About ' : ''}${formatMinutes(facts.minutes)}`);
  const p = facts.price;
  if (p) {
    const amount = formatCost(p.cost);
    if (amount === 'Free') parts.push('Free');
    else if (p.source === 'paid') parts.push(`${amount} each${paidBy ? `, what ${paidBy} paid` : ', paid'}`);
    else parts.push(`≈ ${amount} per person`);
  }
  if (!parts.length) return null;
  const label = parts.join(' · ');
  return (
    <ThemedText type="small" themeColor="textSecondary" accessibilityLabel={`Takes and costs: ${label}${p?.source === 'estimate' ? ' (estimate)' : ''}`}>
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
      {`${total.estimated || total.travel || total.converted.length ? 'About ' : ''}${amount} per person this day`}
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
      {cost ? <CostRows total={fit.cost} amount={cost} /> : <Row label="Cost" value="Not priced yet" />}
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

const CATEGORIES = Object.keys(categoryLabel) as CostCategory[];

/** One cost per person, what it's made of, and what it leaves out. */
function CostRows({ total, amount }: { total: CostTotal; amount: string }) {
  const about = total.estimated || total.travel || total.converted.length;
  const main = total.totals[0]?.currency;
  const notes = [
    total.paid && !total.estimated ? 'What the travelers paid.' : total.paid ? 'Partly what the travelers paid, partly estimates.' : 'Rough estimates.',
    total.splitFor && total.splitFor > 1 ? `Shared costs like stays and cars are split for ${total.splitFor}.` : '',
    total.converted.length && main ? `Converted at about ${total.converted.map((c) => rateNote(c, main)).join(', ')}.` : '',
    `Not included: ${total.unpriced ? `${total.unpriced} stop${total.unpriced > 1 ? 's' : ''} with no price, ` : ''}shopping, tips and extras.`,
  ].filter(Boolean);
  return (
    <View style={styles.row}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.label}>
        Cost
      </ThemedText>
      <View style={styles.value}>
        <ThemedText type="smallBold">{`${about ? 'About ' : ''}${amount} per person`}</ThemedText>
        <View style={styles.breakdown}>
          {CATEGORIES.map((c) => {
            const t = total.byCategory[c];
            if (!t || t.highCents === 0) return null;
            return (
              <View key={c} style={styles.line}>
                <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
                  {categoryLabel[c]}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {formatTotalPart(total, t)}
                </ThemedText>
              </View>
            );
          })}
        </View>
        <ThemedText type="small" themeColor="textSecondary" style={styles.fine}>
          {notes.join(' ')}
        </ThemedText>
      </View>
    </View>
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
  duration,
  currency,
  onSave,
  onCancel,
}: {
  value?: CostEstimate;
  /** How long the stop takes, in minutes, if set. */
  duration?: number;
  currency: string;
  onSave: (cost: CostEstimate | undefined, minutes: number | undefined) => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const asText = (c?: number) => (c === undefined ? '' : String(c / 100));
  const [low, setLow] = useState(asText(value?.lowCents));
  const [high, setHigh] = useState(asText(value?.highCents));
  const [cur, setCur] = useState(value?.currency ?? currency);
  const [per, setPer] = useState<CostEstimate['per']>(value?.per ?? 'person');
  const [time, setTime] = useState(duration ? formatMinutes(duration) : '');
  const [error, setError] = useState<string | null>(null);
  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];

  const save = () => {
    const minutes = time.trim() ? parseDuration(time.replace(/\bh (\d+) min\b/, 'h$1')) : undefined;
    if (time.trim() && minutes === undefined) return setError('Type how long, like 90 min or 1.5 h.');
    if (!low.trim()) return onSave(undefined, minutes);
    const lowCents = parseAmount(low);
    if (lowCents === undefined) return setError('Type a cost, like 15 or 15.50.');
    const highCents = high.trim() ? parseAmount(high) : undefined;
    if (high.trim() && (highCents === undefined || highCents < lowCents)) return setError('The “up to” amount should be a number above the first.');
    const code = cur.trim().toUpperCase();
    if (!/^[A-Z]{3}$/.test(code)) return setError('Use a 3-letter currency code, like EUR or USD.');
    onSave({ lowCents, ...(highCents && highCents > lowCents ? { highCents } : {}), currency: code, per }, minutes);
  };

  return (
    <View style={styles.editor}>
      <ThemedText type="smallBold">How long it takes</ThemedText>
      <TextInput value={time} onChangeText={setTime} placeholder="e.g. 90 min or 2 h" placeholderTextColor={theme.textSecondary} accessibilityLabel="How long it takes" style={[input, styles.time]} />
      <ThemedText type="smallBold">Rough cost</ThemedText>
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
        {value || duration ? <TextAction label="Clear both" onPress={() => onSave(undefined, undefined)} /> : null}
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
  time: { maxWidth: 220 },
  breakdown: { gap: 1, marginTop: 2 },
  line: { flexDirection: 'row', gap: Spacing.two },
  flex: { flex: 1 },
  fine: { fontSize: 12, lineHeight: 17, marginTop: 2 },
  currency: { width: 72 },
  toggle: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: Spacing.three, paddingVertical: 6, minHeight: 36, justifyContent: 'center' },
  actions: { flexDirection: 'row', gap: Spacing.four },
});
