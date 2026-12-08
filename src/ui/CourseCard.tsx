import { useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { hasThai, thaiRoomOver } from '../core/script';
import { LANGUAGES } from '../reader/languages';
import { rehearsalParams } from '../reader/situations';
import { checkCourseRow, courseRows, courseSummary, lessonRow, unitLesson, unitPlace, wordsToAdd, type CourseRow } from '../tools/courseCard';
import { unitShare, type CourseProgress } from '../tools/courses';
import { checkRow, levelsPassed } from '../tools/unitCheck';
import { useUnitChecks } from '../tools/unitCheckStorage';
import { useApp } from './AppContext';
import { CoursePractice } from './CoursePractice';
import { Card, Icon, Meter, Tappable, Text } from './kit';
import { space, type, useTheme } from './theme';
import { markDeckTap } from './useAnswerTiming';
import { useCourses } from './useCourses';
import { useOpenOnce } from './useOpenOnce';
import { useUnitLessons } from './useUnitLessons';

/**
 * Today's row for each language course (src/tools/courses.ts): the unit being learned, how far along it is, and what is
 * next. A tap opens the course's own screen (CourseScreen.tsx) with the whole unit. The words and grammar already come
 * through Review in course order, so Today only says where the course stands.
 */
export function CourseCards() {
  const courses = useCourses();
  return <>{courses.map((p) => <CourseSummary key={p.language} course={p} />)}</>;
}

function CourseSummary({ course }: { course: CourseProgress }) {
  const c = useTheme();
  const router = useRouter();
  const name = LANGUAGES[course.language].name;
  const unit = course.current === undefined ? undefined : course.units[course.current];
  const check = checkRow(course, useUnitChecks());
  const lines = courseSummary(unit, check);
  const title = unit ? `Unit ${course.current! + 1}: ${unit.unit.title}` : 'Every unit is done';
  return (
    <Tappable onPress={() => router.push({ pathname: '/course', params: { language: course.language } })} accessibilityRole="button" accessibilityLabel={[`${name} course`, title, ...lines].join('. ')}>
      <Card style={{ gap: space.xs }}>
        <View style={{ flexDirection: 'row', gap: space.m, alignItems: 'center' }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ ...type.overline, color: c.textSecondary }}>{`${name} course`}</Text>
            <Text style={{ ...type.headline, color: c.text }}>{title}</Text>
          </View>
          <Icon name="chevron.right" size={13} color={c.textDim} />
        </View>
        {unit ? <Meter value={unitShare(unit)} color={c.accent} label={`${Math.round(unitShare(unit) * 100)}% of this unit`} /> : null}
        {lines.map((l) => <Text key={l} style={{ ...type.footnote, color: c.textSecondary }}>{l}</Text>)}
      </Card>
    </Tappable>
  );
}

/** The whole unit, on the course's own screen (CourseScreen.tsx): a row each for its words, its grammar, its sentence frames, its audio lesson, its scene, the Practice tools that fit it (CoursePractice.tsx) and its check (src/tools/unitCheck.ts), with the levels whose checks have all passed. The progress is read from the cards; nothing here grades or writes one. */
export function CourseCard({ course }: { course: CourseProgress }) {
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
  const rows: CourseRow[] = unit ? courseRows(unit).flatMap((r) => (r.kind === 'scene' ? [lessonRow(unit, lessons, making), r] : [r])) : [];
  if (check) rows.push(checkCourseRow(check));

  /**
   * What a row does. The trailing icon says where it goes: a chevron opens a page, a play button starts a Review session.
   * A grammar row opens its page and has its own play button for Review; a words or sentence row starts Review itself.
   * A row whose card is waiting for its turn does nothing yet.
   */
  const act = (row: CourseRow): RowAction => {
    if (row.locked) return { icon: 'none' };
    if (row.kind === 'check') {
      if (!check?.open || check.done) return { icon: 'none' };
      return { icon: 'chevron', onPress: () => router.push({ pathname: '/unit-check', params: { language: course.language, unit: course.units[check.unit].unit.id } }) };
    }
    if (!unit) return { icon: 'none' };
    if (row.kind === 'lesson') {
      if (!reader.api || making || lesson?.state === 'making') return { icon: 'none' };
      if (lesson && lesson.state === 'ready') return { icon: 'chevron', onPress: () => router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } }) };
      return lessons ? { icon: 'chevron', onPress: make } : { icon: 'none' };
    }
    if (row.kind === 'words') {
      if (row.missing && reader.api) return { icon: 'chevron', onPress: () => router.push({ pathname: '/read-new-words', params: { deck: course.deck, language: course.language, perDay: '1', first: String(Math.min(wordsToAdd(unit), 10)) } }) };
      return { icon: 'play', onPress: study };
    }
    if (row.missing) return { icon: 'chevron', onPress: () => router.push({ pathname: '/skill-cards', params: { deck: course.deck } }) };
    if (row.kind === 'scene') {
      if (!reader.api) return { icon: 'none' };
      const words = unit.words.filter((w) => w.started).map((w) => ({ text: w.word, english: w.meaning }));
      return { icon: 'chevron', onPress: () => router.push({ pathname: '/tool', params: { ...rehearsalParams(course.language, unit.unit.scene, words), partner: 'scene' } }) };
    }
    if (row.kind === 'point') {
      const open = reader.api ? () => router.push({ pathname: '/read-grammar-point', params: { id: row.id } }) : undefined;
      return { icon: open ? 'chevron' : 'none', onPress: open, play: row.done ? undefined : study };
    }
    return row.done ? { icon: 'none' } : { icon: 'play', onPress: study };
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
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{'Circles fill in as you study these in Review. You don\'t check them off yourself.'}</Text>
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
      {rows.filter((r) => r.kind !== 'check').map(rowView)}
      {unit ? <CoursePractice language={course.language} unit={unit.unit} reader={!!reader.api} /> : null}
      {rows.filter((r) => r.kind === 'check').map(rowView)}
    </Card>
  );

  function rowView(row: CourseRow) {
    const { icon, onPress, play } = act(row);
    const toAdd = unit && row.kind === 'words' && row.missing ? wordsToAdd(unit) : 0;
    const circle = row.fill === 'full' ? 'checkmark.circle.fill' : row.fill === 'partial' ? 'circle.lefthalf.filled' : 'circle';
    const circleColor = row.fill === 'full' ? c.goodInk : row.fill === 'partial' ? c.accent : c.controlEdge;
    // A title with Thai gets a taller first line (kit's Text), so the circle is centered on that line, not on the plain one.
    const titleLine: { lineHeight: number; paddingTop?: number } = (hasThai(row.title) ? thaiRoomOver(type.body) : null) ?? type.body;
    const body = (
      <View style={{ flex: 1, flexDirection: 'row', gap: space.m, alignItems: 'flex-start', paddingVertical: space.s }}>
        <View style={{ height: titleLine.lineHeight, marginTop: titleLine.paddingTop ?? 0, justifyContent: 'center' }}>
          <Icon name={circle} size={20} color={circleColor} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={{ ...type.body, color: c.text }}>{row.title}</Text>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{row.detail}</Text>
          {row.note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{row.note}</Text> : null}
          {toAdd ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{toAdd === 1 ? '1 word to add' : `${toAdd} words to add`}</Text> : null}
        </View>
        {row.busy ? <ActivityIndicator color={c.accent} /> : null}
        {icon === 'chevron' ? <Icon name="chevron.right" size={13} color={c.textDim} /> : null}
        {icon === 'play' ? <Icon name="play.circle.fill" size={24} color={c.accent} /> : null}
      </View>
    );
    const label = [row.title, row.detail, row.note, toAdd ? `${toAdd} to add` : ''].filter(Boolean).join('. ');
    const main = onPress ? (
      <Tappable key={row.id} onPress={onPress} accessibilityRole="button" accessibilityLabel={icon === 'play' ? `${label}. Start reviewing` : label} style={{ flex: 1 }}>{body}</Tappable>
    ) : <View accessible accessibilityLabel={label} accessibilityState={{ disabled: row.locked }} style={{ flex: 1 }}>{body}</View>;
    return (
      <View key={row.id} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, borderTopWidth: 1, borderTopColor: c.border, opacity: row.locked ? 0.45 : 1 }}>
        {main}
        {play ? (
          <Tappable onPress={play} hitSlop={space.s} accessibilityRole="button" accessibilityLabel={`Practice ${row.title} in Review`}>
            <Icon name="play.circle.fill" size={24} color={c.accent} />
          </Tappable>
        ) : null}
      </View>
    );
  }
}

/** What a course row does when tapped, and the icon that says so: a chevron opens a page, a play button starts Review, none is nothing to tap. `play` is a second, separate button that starts Review on a row that opens a page. */
interface RowAction {
  icon: 'chevron' | 'play' | 'none';
  onPress?: () => void;
  play?: () => void;
}
