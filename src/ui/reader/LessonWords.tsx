import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { LESSON_MAX_WORDS } from '../../core/cram';
import type { LessonWord } from '../../core/lessonWords';
import { RemovableChip, SectionTitle, Text, TextButton } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * Lesson on a topic's "Words to teach" part: the words chosen so far, each with a button to take
 * it out, and the two ways to add more (from the decks, or typed in). Nothing here is required:
 * with none chosen, Claude picks the lesson's words from the scene.
 */
export function LessonWords({ words, onRemove, onClear }: { words: LessonWord[]; onRemove: (text: string) => void; onClear: () => void }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: space.s }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', columnGap: space.m }}>
        <View style={{ flexShrink: 1 }}><SectionTitle>Words to teach (optional)</SectionTitle></View>
        {words.length ? <TextButton label="Clear" accessibilityLabel="Remove all words" onPress={onClear} /> : null}
      </View>
      {words.length ? (
        <>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
            {words.map((w) => (
              <RemovableChip key={w.text} label={w.text} detail={w.english} onRemove={() => onRemove(w.text)} />
            ))}
          </View>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{`${words.length} of ${LESSON_MAX_WORDS} words`}</Text>
        </>
      ) : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        <TextButton icon="plus" label="From my decks" onPress={() => router.push('/lesson-words')} />
        <TextButton icon="plus" label="Type a word" onPress={() => router.push('/lesson-word-add')} />
      </View>
    </View>
  );
}
