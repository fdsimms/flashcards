import React, { useMemo } from 'react';
import { Text } from 'react-native';
import { meaningOf, type LastLesson } from '../../core/cram';
import { lineWordIndex, notesForWords } from '../../core/cramLines';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';
import { Card, Group, Help, NavRow, SectionTitle } from '../kit';
import { type, useTheme } from '../theme';

/**
 * From your last lesson, on the page of a cram started with it (`Cram.lastLesson`): the words jotted
 * down there, each saying whether the deck has it (the ones it has joined this cram when it was made,
 * so its talking points use them) or with a tap to make a card, and the notes taken there. It's what
 * was discussed last time, kept in front of the next lesson rather than on the finished cram.
 */
export function LastLessonSection({ last, notes, language, onMakeCard }: {
  last: LastLesson;
  notes: Note[];
  language?: Language;
  /** Makes a card for a word the deck doesn't have, joining this cram; absent while Read & Listen is off. */
  onMakeCard?: (word: string) => void;
}) {
  const c = useTheme();
  const words = useMemo(() => notesForWords(last.words, language ? lineWordIndex(notes, language) : []), [last.words, notes, language]);
  return (
    <>
      <SectionTitle>From your last lesson</SectionTitle>
      {words.length ? (
        <Group>
          {words.map(({ word, note }, i) => (
            <NavRow
              key={word}
              first={i === 0}
              label={word}
              detail={note ? `${meaningOf(note)} · In your deck` : onMakeCard ? 'Not in your deck. Tap to make a card.' : 'Not in your deck.'}
              disabled={!!note || !onMakeCard}
              onPress={() => onMakeCard?.(word)}
            />
          ))}
        </Group>
      ) : null}
      {last.notes ? (
        <Card>
          <Text selectable style={{ ...type.body, color: c.text }}>{last.notes}</Text>
        </Card>
      ) : null}
      {last.from ? <Help>{`Picked up at "${last.from}".`}</Help> : null}
    </>
  );
}
