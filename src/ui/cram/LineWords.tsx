import React from 'react';
import { View } from 'react-native';
import { meaningOf } from '../../core/cram';
import type { LineWord, LineWordsReport } from '../../core/cramLines';
import { headword } from '../../core/forms';
import { ghostWords } from '../../core/ghost';
import { TURN_ON_SERVER } from '../../core/serverCopy';
import { Real } from '../Ghost';
import { GhostRows } from '../Skeleton';
import { Button, Group, Help, NavRow, Tag, Text } from '../kit';
import { space, type, useTheme, type Colors } from '../theme';

/** The tag a word of a line wears: Leech, New (not started) or Still learning; a known word wears none. */
export function StandingTag({ word }: { word: LineWord }) {
  const tag = standingBadge(word, useTheme());
  return tag ? <Tag {...tag} /> : null;
}

/** The tag's text and colors, for a row that takes them as its badge. */
export function standingBadge(word: LineWord, c: Colors): { text: string; color: string; fill: string } | undefined {
  if (word.leech) return { text: 'Leech', color: c.danger, fill: c.dangerFill };
  if (word.standing === 'new') return { text: 'New', color: c.countNew, fill: c.countNewFill };
  if (word.standing === 'shaky') return { text: 'Still learning', color: c.textSecondary, fill: c.fill };
  return undefined;
}

/** One word of a line: the word, its meaning and how well it's known (`standingOf`). */
export function LineWordRow({ word }: { word: LineWord }) {
  const c = useTheme();
  const text = headword(word.note);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      <View style={{ flex: 1 }}>
        <Text style={{ ...type.body, color: c.text }}>{text}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }} numberOfLines={2}>{meaningOf(word.note)}</Text>
      </View>
      <StandingTag word={word} />
    </View>
  );
}

/** A section's heading over its group, as the cram editor's "Start with". */
function Heading({ text }: { text: string }) {
  const c = useTheme();
  return <Text style={{ ...type.subhead, color: c.textSecondary }}>{text}</Text>;
}

/** The same while the cram's words are read: some to practice. In a `Ghost`. */
export function LineWordsSkeleton() {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <Real><Heading text="Words in your lines to practice" /></Real>
      <GhostRows count={4} names={[9, 6, 12, 8]} row={(i) => ({ detail: ghostWords(14 + (i % 3) * 5), badge: { text: 'Still learning', color: c.textSecondary, fill: c.fill } })} />
    </View>
  );
}

/**
 * The top of Words and phrases for a cram practiced by its lines (`lineWordsReport`): the words its
 * lines use that aren't known yet (tagged into the cram by its page), the ones the deck has no card
 * for, the known ones by name, and the cram's own words no line uses, with a way to take them out.
 */
export function LineWordsSection(props: {
  report: LineWordsReport;
  onEditNote: (noteId: string) => void;
  /** Makes a card for a word the deck doesn't have; absent while Read & Listen is off. */
  onMakeCard?: (word: string) => void;
  onTakeOut: (noteIds: string[]) => void;
}) {
  const c = useTheme();
  const { shaky, known, notInDeck, notInLine } = props.report;
  return (
    <View style={{ gap: space.m }}>
      {shaky.length ? (
        <View style={{ gap: space.s }}>
          <Heading text="Words in your lines to practice" />
          <Group>
            {shaky.map((w, i) => (
              <NavRow key={w.note.id} first={i === 0} label={headword(w.note) || 'Untitled'} detail={meaningOf(w.note) || undefined} badge={standingBadge(w, c)} onPress={() => props.onEditNote(w.note.id)} />
            ))}
          </Group>
        </View>
      ) : null}
      {notInDeck.length ? (
        <View style={{ gap: space.s }}>
          <Heading text="Not in your deck" />
          <Group>
            {notInDeck.map((w, i) => (
              <NavRow
                key={w.word}
                first={i === 0}
                label={w.word}
                detail={w.english || undefined}
                disabled={!props.onMakeCard}
                onPress={() => props.onMakeCard?.(w.word)}
              />
            ))}
          </Group>
          <Help>{props.onMakeCard ? 'Tap one to make a card for it.' : `Making a card uses your server. ${TURN_ON_SERVER}`}</Help>
        </View>
      ) : null}
      {known.length ? (
        <Help>{`You know ${known.length === 1 ? 'the other word' : `the other ${known.length} words`} in your lines: ${known.map((w) => headword(w.note)).join(', ')}.`}</Help>
      ) : null}
      {notInLine.length ? (
        <View style={{ gap: space.s }}>
          <Heading text="Not in any line" />
          <Help>{`${notInLine.map((n) => headword(n)).join(', ')}. ${notInLine.length === 1 ? "It's" : "They're"} not in your lines, so Practice doesn't ask ${notInLine.length === 1 ? 'it' : 'them'}, and ${notInLine.length === 1 ? "it doesn't" : "they don't"} go into your next cram.`}</Help>
          <Button variant="secondary" label={notInLine.length === 1 ? 'Take it out of the cram' : 'Take these out of the cram'} onPress={() => props.onTakeOut(notInLine.map((n) => n.id))} />
        </View>
      ) : null}
    </View>
  );
}
