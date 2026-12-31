/**
 * Start a trip with friends: name it, say roughly where and when, then
 * invite people. The plan comes after everyone has said what works.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import { DraftBar } from '@/components/group-ui';
import { Screen } from '@/components/screen';
import { ThemedText } from '@/components/themed-text';
import { Button, Pill } from '@/components/ui';
import { FontFamily, Radius, Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { addMonths, monthOf, monthTitle } from '@/lib/calendar';
import { cleanLine } from '@/lib/group';

export default function NewGroupTrip() {
  const store = useTrips();
  const theme = useTheme();
  const thisMonth = monthOf(new Date().toISOString().slice(0, 10));
  const months = Array.from({ length: 8 }, (_, i) => addMonths(thisMonth, i + 1));
  const [title, setTitle] = useState('');
  const [where, setWhere] = useState('');
  const [month, setMonth] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.backgroundElement }];

  function create() {
    const name = cleanLine(title, 80);
    const place = cleanLine(where, 80);
    if (name.length < 2) return setError('Give the trip a name, like “Lisbon long weekend”.');
    const start = `${month ?? months[1]}-01`;
    const id = store.addTrip({
      title: name,
      destination: place || 'Somewhere new',
      country: '',
      coverEmoji: '🗺️',
      startDate: start,
      endDate: start,
      ...(month ? { roughMonth: month } : {}),
      visibility: 'private',
      days: [],
      votes: [],
      expenses: [],
    });
    router.replace({ pathname: '/group/[id]', params: { id } });
  }

  return (
    <Screen inTabs={false} title="Plan with friends" subtitle="Name it, invite people, and plan around everyone’s dates and wishes.">
      <DraftBar text="✎ Draft · only people you invite can see it" />
      <ThemedText type="smallBold" style={styles.label}>Trip name</ThemedText>
      <TextInput value={title} onChangeText={setTitle} maxLength={80} placeholder="e.g. Lisbon long weekend" placeholderTextColor={theme.textSecondary} accessibilityLabel="Trip name" style={input} />
      <ThemedText type="smallBold" style={styles.label}>Where to? <ThemedText type="small" themeColor="textSecondary">optional, you can decide together</ThemedText></ThemedText>
      <TextInput value={where} onChangeText={setWhere} maxLength={80} placeholder="e.g. Lisbon, Portugal" placeholderTextColor={theme.textSecondary} accessibilityLabel="Where to" style={input} />
      <ThemedText type="smallBold" style={styles.label}>Roughly when?</ThemedText>
      <View style={styles.wrap}>
        <Pressable accessibilityRole="radio" accessibilityState={{ checked: !month }} onPress={() => setMonth(null)}>
          <Pill label="Not sure yet" tone={month ? 'neutral' : 'tint'} />
        </Pressable>
        {months.map((m) => (
          <Pressable key={m} accessibilityRole="radio" accessibilityState={{ checked: month === m }} onPress={() => setMonth(m)}>
            <Pill label={monthTitle(m)} tone={month === m ? 'tint' : 'neutral'} />
          </Pressable>
        ))}
      </View>
      <View style={styles.cta}>
        <Button label="Next: who’s coming?" onPress={create} />
        {error ? <ThemedText type="small" themeColor="warning">{error}</ThemedText> : null}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  label: { marginTop: Spacing.three, marginBottom: Spacing.one },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  cta: { marginTop: Spacing.four, gap: Spacing.two },
  input: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: Radius.sm,
    paddingHorizontal: Spacing.three,
    paddingVertical: 12,
    fontFamily: FontFamily[500],
    fontSize: 16,
  },
});
