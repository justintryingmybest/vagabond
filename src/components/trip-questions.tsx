/**
 * "Questions for Justin" on a published trip: ask the traveler before you
 * fork, and read what they answered. Everything people type here is shown as
 * plain text, never as links.
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { Avatar } from '@/components/social-ui';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTripQuestions, type TripQuestions as Q } from '@/data/questions';
import { useTheme } from '@/hooks/use-theme';
import {
  ANSWER_MAX,
  askedAgo,
  firstName,
  OPEN_PER_TRIP,
  openMine,
  QUESTION_MAX,
  questionProblem,
  sortQuestions,
  type TripQuestion,
} from '@/lib/questions';

type Ready = Extract<Q, { state: 'ready' }>;

export function TripQuestions({ tripId, travelerName }: { tripId: string; travelerName: string }) {
  const q = useTripQuestions(tripId);
  if (q.state === 'off') return null;
  const first = firstName(travelerName);
  return (
    <View>
      <SectionTitle>{q.state === 'ready' && q.answerer ? 'Questions from travelers' : `Questions for ${first}`}</SectionTitle>
      {q.state === 'loading' ? <ActivityIndicator /> : <Body q={q} first={first} />}
    </View>
  );
}

function Body({ q, first }: { q: Ready; first: string }) {
  const list = sortQuestions(q.questions, q.answerer);
  const waiting = q.answerer ? q.questions.filter((x) => !x.answer).length : 0;
  return (
    <Card>
      {q.answerer ? (
        <ThemedText type="small" themeColor="textSecondary">
          {waiting
            ? `${waiting === 1 ? '1 question is' : `${waiting} questions are`} waiting for your answer. Answers show for everyone who looks at this trip.`
            : 'People can ask you about this trip here before they fork it. Your answers show for everyone.'}
        </ThemedText>
      ) : (
        <Ask q={q} first={first} />
      )}
      {list.map((item) => (
        <QuestionItem key={item.id} q={q} item={item} first={first} />
      ))}
      {list.length === 0 && q.answerer ? (
        <ThemedText type="small" themeColor="textSecondary">
          No questions yet.
        </ThemedText>
      ) : null}
    </Card>
  );
}

function useInputStyle() {
  const theme = useTheme();
  return [styles.input, { color: theme.text, borderColor: theme.border, backgroundColor: theme.background }];
}

function Ask({ q, first }: { q: Ready; first: string }) {
  const input = useInputStyle();
  const theme = useTheme();
  const [text, setText] = useState('');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const none = q.questions.length === 0;

  if (!q.signedIn) {
    return (
      <View style={styles.gap}>
        <ThemedText type="small" themeColor="textSecondary">
          {none
            ? `No questions yet. Wondering how far ahead to book, or if a day is worth it? Ask ${first} before you fork.`
            : `Ask ${first} anything before you fork. Answers show here for everyone.`}
        </ThemedText>
        <View style={styles.row}>
          <Button
            variant="secondary"
            label={`Sign in to ask ${first}`}
            onPress={() => router.push({ pathname: '/sign-in', params: { reason: 'ask' } })}
          />
        </View>
      </View>
    );
  }

  const full = openMine(q.questions) >= OPEN_PER_TRIP;
  const send = async () => {
    const problem = questionProblem(text);
    if (problem) return setNote(problem);
    setBusy(true);
    const err = await q.ask(text);
    setBusy(false);
    if (err) return setNote(err);
    setText('');
    setNote(`Sent. ${first} sees it next time they open the trip.`);
  };

  return (
    <View style={styles.gap}>
      {none ? (
        <ThemedText type="small" themeColor="textSecondary">
          {`No questions yet. Ask ${first} anything before you fork, like how far ahead to book.`}
        </ThemedText>
      ) : null}
      {full ? (
        <ThemedText type="small" themeColor="textSecondary">
          {`You have ${OPEN_PER_TRIP} questions waiting for ${first}. You can ask more once they answer.`}
        </ThemedText>
      ) : (
        <>
          <TextInput
            value={text}
            onChangeText={(t) => {
              setText(t.slice(0, QUESTION_MAX + 20));
              setNote(null);
            }}
            placeholder={`Ask ${first} a question`}
            placeholderTextColor={theme.textSecondary}
            multiline
            maxLength={QUESTION_MAX + 20}
            style={[input, styles.multi]}
            accessibilityLabel={`Question for ${first}`}
          />
          <View style={styles.row}>
            {busy ? <ActivityIndicator /> : <Button label="Ask" onPress={send} />}
            <ThemedText type="small" themeColor="textSecondary" style={styles.flex}>
              Your name shows with your question. No links.
            </ThemedText>
          </View>
        </>
      )}
      {note ? (
        <ThemedText type="small" themeColor="textSecondary">
          {note}
        </ThemedText>
      ) : null}
    </View>
  );
}

const REASONS = ['Spam', 'Rude or unsafe', 'Something else'];

function QuestionItem({ q, item, first }: { q: Ready; item: TripQuestion; first: string }) {
  const theme = useTheme();
  const input = useInputStyle();
  const [mode, setMode] = useState<'idle' | 'answer' | 'report' | 'remove'>('idle');
  const [draft, setDraft] = useState(item.answer ?? '');
  const [note, setNote] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const act = async (fn: () => Promise<string | null>, done?: string) => {
    setBusy(true);
    const err = await fn();
    setBusy(false);
    setMode('idle');
    setNote(err ?? done ?? null);
  };

  const links: { label: string; onPress: () => void; tone?: 'tint' }[] = [];
  if (q.answerer) {
    links.push({ label: item.answer ? 'Edit answer' : 'Answer', tone: 'tint', onPress: () => setMode('answer') });
    links.push({ label: 'Remove', onPress: () => setMode('remove') });
  } else if (item.mine) {
    links.push({ label: 'Remove', onPress: () => setMode('remove') });
  } else if (q.signedIn) {
    links.push({ label: 'Report', onPress: () => setMode('report') });
  }

  return (
    <View style={[styles.item, { borderTopColor: theme.border }]}>
      <View style={styles.head}>
        <Avatar name={item.asker} size={28} />
        <View style={styles.flex}>
          <ThemedText type="small">{item.body}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {`${item.mine ? 'You' : item.asker} · ${askedAgo(item)}`}
          </ThemedText>
        </View>
      </View>

      {item.answer && mode !== 'answer' ? (
        <View style={[styles.answer, { borderLeftColor: theme.tint }]}>
          <ThemedText type="smallBold">{q.answerer ? 'Your answer' : `${first} answered`}</ThemedText>
          <ThemedText type="small">{item.answer}</ThemedText>
        </View>
      ) : !item.answer && mode !== 'answer' && !q.answerer ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.indent}>
          {`Waiting for ${first} to answer`}
        </ThemedText>
      ) : null}

      {mode === 'answer' ? (
        <View style={[styles.gap, styles.indent]}>
          <TextInput
            value={draft}
            onChangeText={(t) => setDraft(t.slice(0, ANSWER_MAX))}
            placeholder="Your answer"
            placeholderTextColor={theme.textSecondary}
            multiline
            maxLength={ANSWER_MAX}
            autoFocus
            style={[input, styles.multi]}
            accessibilityLabel={`Answer to: ${item.body.slice(0, 80)}`}
          />
          <View style={styles.row}>
            {busy ? (
              <ActivityIndicator />
            ) : (
              <Button label={item.answer ? 'Save answer' : 'Post answer'} onPress={() => act(() => q.answer(item.id, draft))} />
            )}
            <Link label="Cancel" onPress={() => setMode('idle')} />
          </View>
        </View>
      ) : mode === 'report' ? (
        <View style={[styles.row, styles.indent]}>
          <ThemedText type="small" themeColor="textSecondary">
            What’s wrong with it?
          </ThemedText>
          {REASONS.map((r) => (
            <Link key={r} label={r} tone="tint" onPress={() => act(() => q.report(item.id, r), 'Thanks. Questions reported by several people are hidden until we look at them.')} />
          ))}
          <Link label="Cancel" onPress={() => setMode('idle')} />
        </View>
      ) : mode === 'remove' ? (
        <View style={[styles.row, styles.indent]}>
          <ThemedText type="small" themeColor="textSecondary">
            {item.answer && q.answerer ? 'Remove this question and your answer?' : 'Remove this question?'}
          </ThemedText>
          <Link label="Remove" tone="tint" onPress={() => act(() => q.remove(item.id))} />
          <Link label="Cancel" onPress={() => setMode('idle')} />
        </View>
      ) : links.length ? (
        <View style={[styles.row, styles.indent]}>
          {links.map((l) => (
            <Link key={l.label} {...l} />
          ))}
        </View>
      ) : null}

      {note ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.indent}>
          {note}
        </ThemedText>
      ) : null}
    </View>
  );
}

function Link({ label, onPress, tone }: { label: string; onPress: () => void; tone?: 'tint' }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>
      <ThemedText type={tone ? 'smallBold' : 'small'} themeColor={tone ? 'tint' : 'textSecondary'}>
        {label}
      </ThemedText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  gap: { gap: Spacing.two },
  row: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: Spacing.three },
  flex: { flex: 1 },
  item: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: Spacing.two, gap: Spacing.two },
  head: { flexDirection: 'row', gap: Spacing.two, alignItems: 'flex-start' },
  indent: { marginLeft: 28 + Spacing.two },
  answer: { marginLeft: 28 + Spacing.two, borderLeftWidth: 3, paddingLeft: Spacing.two, gap: 2 },
  input: { borderWidth: 1, borderRadius: 14, fontFamily: 'PlusJakartaSans_500Medium', paddingHorizontal: Spacing.three, paddingVertical: Spacing.two, fontSize: 16 },
  multi: { minHeight: 72, textAlignVertical: 'top' },
});
