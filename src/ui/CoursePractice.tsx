import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { Language } from '../reader/api';
import { courseToolButtons } from '../tools/courseCard';
import type { CourseUnit } from '../tools/courses';
import { Chip, Icon, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';

/**
 * A course unit's Practice row (CourseCard.tsx): the Practice tools that fit the unit, a button each, opening the
 * tool in the course's language (courseToolButtons). A tool has nothing to finish, so the row has no check circle and
 * nothing here counts toward the unit.
 */
export function CoursePractice({ language, unit, reader }: { language: Language; unit: CourseUnit; reader: boolean }) {
  const c = useTheme();
  const router = useRouter();
  const buttons = courseToolButtons(language, unit, reader);
  if (!buttons.length) return null;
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
        {buttons.map((b) => (
          <Chip key={b.label} label={b.label} onPress={() => router.push({ pathname: '/tool', params: b.params })} />
        ))}
      </View>
    </View>
  );
}
