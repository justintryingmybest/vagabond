/**
 * Pieces and the fork tree on trip pages: credit lines on taken stops and
 * days, "Take" links, the note to the original traveler, and the tree of
 * published forks (src/lib/pieces.ts).
 */
import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Avatar } from '@/components/social-ui';
import { BlurbEditor } from '@/components/review-ui';
import { ThemedText } from '@/components/themed-text';
import { Card, Pill, SectionTitle } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTrips } from '@/data/trip-store';
import { useTheme } from '@/hooks/use-theme';
import { FORK_NOTE_MAX, forkTree, privateCopies, type TreeNode } from '@/lib/pieces';
import { cleanNote } from '@/lib/review';
import type { PieceCredit, Trip } from '@/lib/types';

const openTrip = (id: string) => router.push({ pathname: '/t/[slug]', params: { slug: id } });

/** "From Alex’s “Lisbon”", tapping through to their trip. */
export function PieceCreditLine({ from, what = 'From' }: { from: PieceCredit; what?: string }) {
  const theme = useTheme();
  return (
    <ThemedText
      type="small"
      accessibilityRole="link"
      onPress={() => openTrip(from.tripId)}
      style={{ color: theme.textSecondary }}>
      {`${what} ${from.authorName}’s `}
      <ThemedText type="small" style={{ color: theme.tint }}>{`“${from.title}” ›`}</ThemedText>
    </ThemedText>
  );
}

/** The trips this one mixed in, credited, under the "Forked from" line. */
export function MixedFromLine({ trip }: { trip: Trip }) {
  if (!trip.mixedFrom?.length) return null;
  return (
    <View style={styles.mixed}>
      {trip.mixedFrom.map((c) => (
        <PieceCreditLine key={c.tripId} from={c} what="Has pieces of" />
      ))}
    </View>
  );
}

/** "Take this day" or "Add to my trip", opening the take screen. */
export function TakeLink({ trip, dayId, stopId, label }: { trip: Trip; dayId?: string; stopId?: string; label?: string }) {
  const theme = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      hitSlop={8}
      onPress={() =>
        router.push({
          pathname: '/take/[id]',
          params: { id: trip.slug ?? trip.id, ...(dayId ? { day: dayId } : {}), ...(stopId ? { stop: stopId } : {}) },
        })
      }>
      <ThemedText type="smallBold" style={{ color: theme.tint }}>
        {label ?? (stopId ? '+ Add to my trip' : '+ Take this day')}
      </ThemedText>
    </Pressable>
  );
}

/** On your fork: a note to the original traveler, shown under their trip once yours is published. */
export function ForkNoteCard({ trip, toName }: { trip: Trip; toName: string }) {
  const store = useTrips();
  const theme = useTheme();
  const [editing, setEditing] = useState(false);
  const note = cleanNote(trip.forkNote, FORK_NOTE_MAX);
  return (
    <Card style={styles.card}>
      <ThemedText type="smallBold">{`A note for ${toName}`}</ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {trip.publishedAt
          ? `Shows with your trip under ${toName}’s, in its forks.`
          : `What would you tell ${toName}? It shows with your trip under theirs once you publish. Until then nobody sees it.`}
      </ThemedText>
      {editing ? (
        <BlurbEditor
          value={note}
          max={FORK_NOTE_MAX}
          placeholder="What you changed and why, or a tip they'd want to hear."
          onCancel={() => setEditing(false)}
          onSave={(text) => {
            store.setForkNote(trip.id, text);
            setEditing(false);
          }}
        />
      ) : note ? (
        <ThemedText type="small" style={[styles.quote, { borderLeftColor: theme.tint }]}>{`“${note}”`}</ThemedText>
      ) : null}
      {!editing ? (
        <Pressable accessibilityRole="button" hitSlop={8} onPress={() => setEditing(true)}>
          <ThemedText type="smallBold" style={{ color: theme.tint }}>
            {note ? 'Edit note' : `+ Write a note to ${toName}`}
          </ThemedText>
        </Pressable>
      ) : null}
    </Card>
  );
}

/**
 * Who forked this trip or took pieces of it, what they changed, and what
 * they'd tell its traveler. Only published trips are listed; forks kept
 * private are a count, never names.
 */
export function ForkTree({ trip, forks, authorName }: { trip: Trip; forks: number; authorName: string }) {
  const store = useTrips();
  if (!trip.publishedAt) return null;
  const tree = forkTree(trip, store.trips);
  const hidden = privateCopies(forks, tree);
  return (
    <>
      <SectionTitle>Forks of this trip</SectionTitle>
      <Card style={styles.card}>
        {tree.length === 0 && hidden === 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            Nobody has forked this trip yet. When people publish their version, it shows here with what they changed.
          </ThemedText>
        ) : null}
        {tree.map((n, i) => (
          <Branch key={n.trip.id} node={n} parentAuthor={authorName} level={0} first={i === 0} />
        ))}
        {hidden > 0 ? (
          <ThemedText type="small" themeColor="textSecondary">
            {tree.length
              ? `Plus ${hidden} ${hidden === 1 ? 'traveler who keeps their copy' : 'travelers who keep their copies'} private.`
              : `Forked by ${hidden} ${hidden === 1 ? 'traveler' : 'travelers'} who ${hidden === 1 ? 'keeps their copy' : 'keep their copies'} private so far.`}
          </ThemedText>
        ) : null}
      </Card>
    </>
  );
}

function Branch({ node, parentAuthor, level, first }: { node: TreeNode; parentAuthor: string; level: number; first: boolean }) {
  const store = useTrips();
  const theme = useTheme();
  const name = store.userName(node.trip.authorId);
  return (
    <View style={[styles.branch, level > 0 && { marginLeft: Spacing.four, borderLeftColor: theme.border, borderLeftWidth: 2, paddingLeft: Spacing.three }, !first && level === 0 && styles.gapTop]}>
      <Pressable accessibilityRole="link" onPress={() => openTrip(node.trip.slug ?? node.trip.id)} style={styles.head}>
        <Avatar name={name} size={32} />
        <View style={styles.flex}>
          <ThemedText type="smallBold">{name}</ThemedText>
          <ThemedText type="small" style={{ color: theme.tint }} numberOfLines={1}>
            {`${node.trip.coverEmoji} ${node.trip.title} ›`}
          </ThemedText>
        </View>
        <Pill tone={node.via === 'fork' ? 'tint' : 'neutral'} label={node.via === 'fork' ? 'Forked' : 'Took pieces'} />
      </Pressable>
      {node.changes.map((c) => (
        <ThemedText key={c} type="small" themeColor="textSecondary">{`• ${c}`}</ThemedText>
      ))}
      {node.note ? (
        <View style={styles.noteBox}>
          <ThemedText type="small" themeColor="textSecondary">{`${name} to ${parentAuthor === 'You' ? 'you' : parentAuthor}`}</ThemedText>
          <ThemedText type="small" style={[styles.quote, { borderLeftColor: theme.tint }]}>{`“${node.note}”`}</ThemedText>
        </View>
      ) : null}
      {node.children.map((c) => (
        <Branch key={c.trip.id} node={c} parentAuthor={name} level={level + 1} first />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { gap: Spacing.two, marginTop: Spacing.two },
  mixed: { gap: 2, marginTop: 2 },
  branch: { gap: Spacing.one, paddingTop: Spacing.two },
  head: { flexDirection: 'row', alignItems: 'center', gap: Spacing.two },
  flex: { flex: 1 },
  gapTop: { marginTop: Spacing.two },
  noteBox: { gap: 2, marginTop: Spacing.one },
  quote: { borderLeftWidth: 3, paddingLeft: Spacing.two, fontStyle: 'italic' },
});
