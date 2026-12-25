import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { AudioLesson } from '../reader/api';
import { unitRow } from '../tools/courseCard';
import type { CourseProgress } from '../tools/courses';
import type { UnitCheckRecord } from '../tools/unitCheck';
import { FillCircle } from './CourseCard';
import { Unread, useUnread } from './Ghost';
import { Icon, Section, Tappable, Text } from './kit';
import { hairline, space, type, useTheme } from './theme';

/**
 * Every unit of a course, under the one under way on the course's screen (CourseScreen.tsx): where each stands (`unitRow`),
 * and a tap opens it. The course moves on once a unit's words and grammar are in Review, which is when its audio lesson,
 * scene and check open, so this is how an earlier unit's are reached.
 */
export function CourseUnits({ course, records, lessons }: { course: CourseProgress; records: readonly UnitCheckRecord[]; lessons: AudioLesson[] | null | undefined }) {
  const c = useTheme();
  const router = useRouter();
  const unread = useUnread();
  return (
    <Section title="All units">
      <View>
        {course.units.map((u, i) => {
          const row = unitRow(course, i, records, lessons);
          return (
            <Tappable
              key={u.unit.id}
              onPress={() => router.push({ pathname: '/course', params: { language: course.language, unit: u.unit.id } })}
              accessibilityRole="button"
              accessibilityLabel={[row.title, ...row.lines].join('. ')}
              scaleTo={1}
            >
              <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center', paddingVertical: space.m, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>
                <View style={{ flex: 1, flexDirection: 'row', gap: space.m, alignItems: 'flex-start' }}>
                  <View style={{ height: type.body.lineHeight, justifyContent: 'center' }}>
                    <FillCircle fill={row.fill} />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Text style={{ ...type.body, color: c.text }}>{row.title}</Text>
                    {unread ? <Unread><Text style={{ ...type.footnote, color: c.textSecondary }}>12 of 20 words studied</Text></Unread>
                      : row.lines.map((l) => <Text key={l} style={{ ...type.footnote, color: c.textSecondary }}>{l}</Text>)}
                  </View>
                </View>
                <Icon name="chevron.right" size={13} color={c.textDim} />
              </View>
            </Tappable>
          );
        })}
      </View>
    </Section>
  );
}
