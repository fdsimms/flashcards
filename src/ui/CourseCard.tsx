import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { rehearsalParams } from '../reader/situations';
import { courseRows, unitPlace, wordsToAdd, type CourseRow } from '../tools/courseCard';
import { unitShare, type CourseProgress } from '../tools/courses';
import { useApp } from './AppContext';
import { Card, Icon, Meter, Tappable, Text } from './kit';
import { space, type, useTheme } from './theme';
import { markDeckTap } from './useAnswerTiming';
import { useCourses } from './useCourses';
import { useOpenOnce } from './useOpenOnce';

/**
 * Today's card for each language course (src/tools/courses.ts): the unit being learned, how far along it is, and a
 * row each for its words, its grammar, its sentence frames and its scene. Everything on it is read from the cards;
 * nothing here grades or writes one.
 */
export function CourseCards() {
  const courses = useCourses();
  return <>{courses.map((p) => <CourseCard key={p.language} course={p} />)}</>;
}

function CourseCard({ course }: { course: CourseProgress }) {
  const c = useTheme();
  const router = useRouter();
  const { reader } = useApp();
  const study = useOpenOnce(() => { markDeckTap(); router.push({ pathname: '/review', params: { deck: course.deck } }); });
  const name = LANGUAGES[course.language].name;
  const place = unitPlace(course);
  const unit = course.current === undefined ? undefined : course.units[course.current];

  const tap = (row: CourseRow): (() => void) | undefined => {
    if (!unit) return undefined;
    if (row.kind === 'words') {
      if (row.missing && reader.api) return () => router.push({ pathname: '/read-new-words', params: { deck: course.deck, language: course.language, perDay: '1', first: String(Math.min(wordsToAdd(unit), 10)) } });
      return study;
    }
    if (row.missing) return () => router.push({ pathname: '/skill-cards', params: { deck: course.deck } });
    if (row.kind === 'scene') {
      if (!reader.api) return undefined;
      const words = unit.words.filter((w) => w.started).map((w) => ({ text: w.word, english: w.meaning }));
      return () => router.push({ pathname: '/tool', params: { ...rehearsalParams(course.language, unit.unit.scene, words), partner: 'scene' } });
    }
    return row.done ? undefined : study;
  };

  return (
    <Card style={{ gap: 0, paddingVertical: space.s }}>
      <View style={{ gap: space.xs, paddingVertical: space.s }}>
        <Text style={{ ...type.overline, color: c.textSecondary }}>{`${name} course`}</Text>
        {unit ? (
          <>
            <Text style={{ ...type.headline, color: c.text }}>{`Unit ${course.current! + 1}: ${unit.unit.title}`}</Text>
            <Meter value={unitShare(unit)} color={c.accent} label={`${Math.round(unitShare(unit) * 100)}% of this unit`} style={{ marginTop: space.xs }} />
            {place ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{place}</Text> : null}
          </>
        ) : (
          <Text style={{ ...type.headline, color: c.text }}>Every unit is done</Text>
        )}
      </View>
      {unit ? courseRows(unit).map((row) => {
        const onPress = tap(row);
        const toAdd = row.kind === 'words' && row.missing ? wordsToAdd(unit) : 0;
        const body = (
          <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'flex-start', paddingVertical: space.s, borderTopWidth: 1, borderTopColor: c.border }}>
            <Icon name={row.done ? 'checkmark.circle.fill' : 'circle'} size={20} color={row.done ? c.goodInk : c.controlEdge} />
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ ...type.body, color: c.text }}>{row.title}</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{row.detail}</Text>
              {toAdd ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{toAdd === 1 ? '1 word to add' : `${toAdd} words to add`}</Text> : null}
            </View>
            {onPress ? <Icon name="chevron.right" size={13} color={c.textDim} /> : null}
          </View>
        );
        const label = [row.title, row.detail, toAdd ? `${toAdd} to add` : ''].filter(Boolean).join('. ');
        return onPress ? (
          <Tappable key={row.id} onPress={onPress} accessibilityRole="button" accessibilityLabel={label}>{body}</Tappable>
        ) : <View key={row.id} accessible accessibilityLabel={label}>{body}</View>;
      }) : null}
    </Card>
  );
}
