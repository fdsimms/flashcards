import React from 'react';
import { View } from 'react-native';
import type { LessonReview } from '../../reader/api';
import { reviewMinutes } from '../../reader/lessons';
import { CardFigures } from '../CardFigures';
import { CardStack } from '../CardPile';
import { Button, Divider, ErrorNote, Screen, Section, Text } from '../kit';
import { sheetFooter, SheetScroll } from '../SheetScroll';
import { MIN_TAP, space, type, usePaper } from '../theme';

/**
 * The review on offer, on its own screen from the Listen tab's New lesson (docs/read-and-listen/architecture.md,
 * Audio lessons): phrases noted in earlier lessons (Again, or answered slowly), made into a short lesson of
 * their own when asked for, like any lesson, and then in the list to play. Nothing here touches a card.
 */
export function LessonReviewPage({ title, review, onMake, busy, error }: { title: string; review: LessonReview; onMake: () => void; busy: boolean; error: string | null }) {
  const c = usePaper();
  const minutes = reviewMinutes(review.phrases);
  const phrases = (n: number) => `${n} ${n === 1 ? 'phrase' : 'phrases'}`;
  return (
    <Screen title={title} {...sheetFooter(c, <Button label="Make the review" onPress={onMake} busy={busy} />)}>
      <SheetScroll
        top={(
          <CardStack>
            <View style={{ gap: space.m }}>
              <CardFigures
                spoken={`${phrases(review.phrases)}, about ${minutes} ${minutes === 1 ? 'minute' : 'minutes'}`}
                figures={[{ value: review.phrases, label: review.phrases === 1 ? 'phrase' : 'phrases' }, { value: minutes, label: minutes === 1 ? 'minute' : 'minutes' }]}
              />
              <Text style={{ ...type.subhead, color: c.text, textAlign: 'center' }}>The ones you asked to hear again or answered slowly.</Text>
            </View>
          </CardStack>
        )}
      >
        {error ? <ErrorNote message={error} /> : null}
        <Section title={review.lessons.length === 1 ? 'From this lesson' : 'From these lessons'}>
          <View>
            {review.lessons.map((l, i) => (
              <View key={`${i}:${l.title}`} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP, paddingVertical: space.m }}>
                {i ? <Divider inset={0} end={0} /> : null}
                <Text style={{ ...type.body, color: c.text, flex: 1 }}>{l.title}</Text>
                <Text style={{ ...type.body, fontWeight: '600', color: c.text, fontVariant: ['tabular-nums'] }}>{phrases(l.count)}</Text>
              </View>
            ))}
          </View>
        </Section>
      </SheetScroll>
    </Screen>
  );
}
