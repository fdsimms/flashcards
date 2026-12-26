import { Stack, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { courseProgress, type CourseProgress } from '../tools/courses';
import { useApp } from './AppContext';
import { CourseCard } from './CourseCard';
import { CourseUnitRows } from './CourseUnitRows';
import { CourseUnits } from './CourseUnits';
import { deckShortName } from './deckShortName';
import { Form, Unread } from './Ghost';
import { Help, Screen, SECTION_GAP } from './kit';
import { SheetScroll } from './SheetScroll';
import { useCourses } from './useCourses';
import { useUnitLessons } from './useUnitLessons';

/**
 * A language's course in full: the unit under way on a card (CourseCard.tsx), a row for each part of it on the sheet
 * (CourseUnitRows.tsx), then every unit (CourseUnits.tsx). With `unitId` it is that unit's own page, from its row there. Today shows only a row that opens this.
 * A course has no settings of its own: what paces it (new cards a day, the daily goal, skill cards) is its deck's, so the
 * gear opens that deck's options, as the deck's own page does (DeckOverview.tsx).
 */
export function CourseScreen({ language, unitId }: { language: Language; unitId?: string }) {
  const router = useRouter();
  const courses = useCourses();
  const course = courses?.find((p) => p.language === language);
  // What a course teaches is the app's own, so its units are named at once, and only how far each one is waits for the deck.
  const plan = useMemo(() => courseProgress(language, '', [], [], new Set()), [language]);
  const shown = course ?? (courses ? undefined : plan);
  const at = unitId && shown ? shown.units.findIndex((u) => u.unit.id === unitId) : -1;
  return (
    <Screen
      title={at >= 0 ? `Unit ${at + 1}` : `${LANGUAGES[language].name} course`}
      toolbar={course ? <Stack.Toolbar placement="right"><Stack.Toolbar.Button icon="gearshape" accessibilityLabel={`Options for "${deckShortName(course.deck)}"`} onPress={() => router.push({ pathname: '/deck-options', params: { deck: course.deck } })} /></Stack.Toolbar> : undefined}
    >
      {shown ? <CourseBody course={shown} loading={!course} at={at >= 0 ? at : undefined} />
        : <SheetScroll><Help>This course isn't available.</Help></SheetScroll>}
    </Screen>
  );
}

/** One unit when `at` names it, else the unit under way and the list of them all. */
function CourseBody({ course, loading, at }: { course: CourseProgress; loading: boolean; at: number | undefined }) {
  const { reader } = useApp();
  const index = at ?? course.current;
  const lesson = useUnitLessons(reader.api, course.language, index === undefined ? undefined : course.units[index]);
  // Which unit is under way isn't known yet either, so without `at` all of it is gray.
  const Known = at === undefined ? Unread : React.Fragment;
  return (
    <SheetScroll gap={SECTION_GAP} top={<Form loading={loading} gap={0}><Known><CourseCard course={course} index={index} /></Known></Form>}>
      <Form loading={loading} gap={SECTION_GAP}>
        <Known><CourseUnitRows course={course} index={index} lesson={lesson} /></Known>
        {at === undefined ? <CourseUnits course={course} /> : null}
      </Form>
    </SheetScroll>
  );
}
