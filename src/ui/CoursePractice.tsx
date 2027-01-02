import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { Language } from '../reader/api';
import { LESSON_UNIT, TUTOR } from '../reader/picture/lesson';
import { rehearsalParams } from '../reader/situations';
import { courseToolButtons, scenePhrases } from '../tools/courseCard';
import type { UnitProgress } from '../tools/courses';
import { Chip, Icon, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';

/**
 * A course unit's Practice row (CourseUnitRows.tsx): a lesson with a tutor where one is written for it, an audio lesson on its words and its scene to act out in Situations,
 * which all need the server, then the Practice tools that fit it (courseToolButtons), a button each. None of it has to be
 * done, so the row has no check circle and nothing here counts toward the unit. `lesson` is `useUnitLessons`.
 */
export function CoursePractice({ language, unit, reader, lesson }: { language: Language; unit: UnitProgress; reader: boolean; lesson: { line: string | undefined; open: () => void } }) {
  const c = useTheme();
  const router = useRouter();
  // The lesson written for this unit's words (src/reader/picture/lesson.ts).
  const tutored = unit.unit.id === LESSON_UNIT;
  const tools = courseToolButtons(language, unit.unit, reader);
  if (!reader && !tools.length) return null;
  const actOut = () => {
    router.push({ pathname: '/tool', params: { ...rehearsalParams(language, unit.unit.scene, scenePhrases(unit)), partner: 'scene' } });
  };
  return (
    <View style={{ gap: space.s, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
      <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
        <Icon name="arrow.up.right.circle.fill" size={20} color={c.accent} />
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...type.body, color: c.text }}>Practice</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>Tools for this unit</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s, paddingLeft: 20 + space.m }}>
        {reader ? (
          <>
            {tutored ? <Chip label={`Lesson with ${TUTOR.name}`} onPress={() => router.push({ pathname: '/tool', params: { id: 'situations', language, game: 'lesson' } })} /> : null}
            <Chip label="Audio lesson" onPress={lesson.open} />
            <Chip label="Situations" onPress={actOut} />
          </>
        ) : null}
        {tools.map((b) => (
          <Chip key={b.label} label={b.label} onPress={() => router.push({ pathname: '/tool', params: b.params })} />
        ))}
      </View>
      {reader && lesson.line ? <Text accessibilityLiveRegion="polite" style={{ ...type.footnote, color: c.textSecondary, paddingLeft: 20 + space.m }}>{lesson.line}</Text> : null}
    </View>
  );
}
