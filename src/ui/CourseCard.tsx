import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../core/failure';
import type { Api, AudioLesson, Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { loadNarrator } from '../reader/lessonStorage';
import { POLL_MS } from '../reader/lessons';
import { rehearsalParams } from '../reader/situations';
import { checkCourseRow, courseRows, lessonPhrases, lessonRow, unitLesson, unitPlace, wordsToAdd, type CourseRow } from '../tools/courseCard';
import { unitShare, type CourseProgress, type UnitProgress } from '../tools/courses';
import { checkRow, levelsPassed } from '../tools/unitCheck';
import { useUnitChecks } from '../tools/unitCheckStorage';
import { useApp } from './AppContext';
import { Card, Icon, Meter, Tappable, Text } from './kit';
import { loadParticle } from './speakerPref';
import { space, type, useTheme } from './theme';
import { markDeckTap } from './useAnswerTiming';
import { useCourses } from './useCourses';
import { useOpenOnce } from './useOpenOnce';

/**
 * Today's card for each language course (src/tools/courses.ts): the unit being learned, how far along it is, and a
 * row each for its words, its grammar, its sentence frames, its audio lesson, its scene and its check
 * (src/tools/unitCheck.ts), with the levels whose checks have all passed. The progress is read from the cards; nothing
 * here grades or writes one.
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
  const records = useUnitChecks();
  const check = checkRow(course, records);
  const levels = levelsPassed(course, records);
  const { lessons, making, make } = useUnitLessons(reader.api, course.language, unit);
  const lesson = unit && lessons ? unitLesson(unit, lessons) : undefined;
  const rows: CourseRow[] = unit ? courseRows(unit).flatMap((r) => (r.kind === 'scene' ? [lessonRow(unit, lessons), r] : [r])) : [];
  if (check) rows.push(checkCourseRow(check));

  const tap = (row: CourseRow): (() => void) | undefined => {
    if (row.kind === 'check') {
      if (!check?.open || check.done) return undefined;
      return () => router.push({ pathname: '/unit-check', params: { language: course.language, unit: course.units[check.unit].unit.id } });
    }
    if (!unit) return undefined;
    if (row.kind === 'lesson') {
      if (!reader.api || making || lesson?.state === 'making') return undefined;
      if (lesson && lesson.state === 'ready') return () => router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } });
      return lessons ? make : undefined;
    }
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
        {levels.length ? (
          <>
            <Text style={{ ...type.subhead, fontWeight: '600', color: c.goodInk }}>{`${levels[levels.length - 1]} done`}</Text>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{"By Franki's unit checks, not an official test"}</Text>
          </>
        ) : null}
      </View>
      {rows.map((row) => {
        const onPress = tap(row);
        const toAdd = unit && row.kind === 'words' && row.missing ? wordsToAdd(unit) : 0;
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
      })}
    </Card>
  );
}

/**
 * Read & Listen's audio lessons in the course's language, for the unit's lesson row: read as Today comes into view, and
 * again while one is being made. `make` asks for the unit's, on its scene from its words. `lessons` is undefined while
 * they're read and null without Read & Listen.
 */
function useUnitLessons(api: Api | null, language: Language, unit: UnitProgress | undefined) {
  const [lessons, setLessons] = useState<AudioLesson[] | undefined>();
  const [making, setMaking] = useState(false);
  const asking = useRef(false);
  const read = useCallback(() => {
    if (!api) return;
    api.lessons(language).then((r) => setLessons(r.lessons)).catch(() => undefined);
  }, [api, language]);
  useFocusEffect(read);
  const waiting = !!unit && !!lessons && unitLesson(unit, lessons)?.state === 'making';
  useEffect(() => {
    if (!waiting) return;
    const t = setInterval(read, POLL_MS);
    return () => clearInterval(t);
  }, [waiting, read]);
  const make = async () => {
    if (!api || !unit || asking.current) return;
    asking.current = true;
    setMaking(true);
    try {
      const [narrator, particle] = await Promise.all([loadNarrator(), loadParticle()]);
      const phrases = lessonPhrases(unit);
      // With none of the unit's words in the deck yet, the lesson picks its own for the scene.
      await api.makeLesson(language, unit.unit.scene, narrator || undefined, language === 'th' ? particle : undefined, phrases.length ? phrases : undefined);
      read();
    } catch (e) {
      Alert.alert("Couldn't ask for the lesson", failureText(e, { next: 'Try again.' }));
    } finally {
      asking.current = false;
      setMaking(false);
    }
  };
  return { lessons: api ? lessons : null, making, make: () => void make() };
}
