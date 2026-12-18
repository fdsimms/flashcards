import React from 'react';
import { View } from 'react-native';
import type { LessonReview } from '../../reader/api';
import { reviewDetail, reviewMinutes } from '../../reader/lessons';
import { Button, ErrorNote, Tag, Text } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * The review on offer, on its own screen from the Listen tab's New lesson (docs/read-and-listen/architecture.md,
 * Audio lessons): phrases noted in earlier lessons (Again, or answered slowly), made into a short lesson of
 * their own when asked for, like any lesson, and then in the list to play. Nothing here touches a card.
 */
export function LessonReviewPage({ review, onMake, busy, error }: { review: LessonReview; onMake: () => void; busy: boolean; error: string | null }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ ...type.body, color: c.text }}>{reviewDetail(review)}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{`About ${reviewMinutes(review.phrases)} min.`}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.xs }}>
        {review.lessons.map((l, i) => <Tag key={`${i}:${l.title}`} text={`${l.title} (${l.count})`} color={c.textSecondary} fill={c.fill} />)}
      </View>
      <Button label="Make the review" onPress={onMake} busy={busy} />
      {error ? <ErrorNote message={error} /> : null}
    </View>
  );
}
