import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { Language } from '../reader/api';
import type { CourseProgress } from '../tools/courses';
import { lockedText } from '../tools/weeklyTest';
import { haptic } from './haptics';
import { Card, Divider, Icon, Tappable, Text } from './kit';
import { radius, smooth, space, type, useTheme } from './theme';
import { useWeeklyTestsDue } from './useWeeklyTestsDue';

/**
 * The weekly tests due this week in languages other than Today's plan's (src/tools/weeklyTest.ts), under the plan: each
 * opens once the day's reviews in its language are done. Nothing when there are none; the plan's own language's test
 * is an item in the plan (`except`).
 */
export function WeeklyTestsCard({ courses, except }: { courses: readonly CourseProgress[] | undefined; except?: Language }) {
  const c = useTheme();
  const router = useRouter();
  const due = useWeeklyTestsDue(courses);
  const tests = due?.tests.filter((t) => t.state !== 'taken' && t.language !== except) ?? [];
  if (!tests.length) return null;
  return (
    <Card>
      <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>Weekly tests</Text>
      <View style={{ backgroundColor: c.fill, borderRadius: radius.m, overflow: 'hidden', ...smooth }}>
        {tests.map((t, i) => {
          const locked = t.state === 'locked';
          const detail = locked ? lockedText(t.name) : `${t.questions} questions on what you studied`;
          return (
            <Tappable
              key={t.language}
              disabled={locked}
              onPress={() => { haptic.tap(); router.push({ pathname: '/weekly-test', params: { language: t.language } }); }}
              accessibilityRole="button"
              accessibilityState={{ disabled: locked }}
              accessibilityLabel={`Weekly test: ${t.name}. ${detail}. About ${t.minutes} minutes`}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 52, paddingVertical: space.s, paddingHorizontal: space.m }}
            >
              {i === 0 ? null : <Divider inset={space.m + 26 + space.m} />}
              <View style={{ width: 26, height: 26, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: c.border }}>
                <Icon name={locked ? 'lock' : 'checkmark.seal'} size={11} color={c.textSecondary} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={{ ...type.subhead, fontWeight: '500', color: locked ? c.textSecondary : c.text }}>{`Weekly test: ${t.name}`}</Text>
                <Text style={{ ...type.footnote, color: c.textSecondary }}>{detail}</Text>
                {locked ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>Open until Sunday</Text>}
              </View>
              <Text style={{ ...type.footnote, color: c.textTertiary, fontVariant: ['tabular-nums'] }}>{`${t.minutes} min`}</Text>
            </Tappable>
          );
        })}
      </View>
    </Card>
  );
}
