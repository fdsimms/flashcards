import { Stack, useRouter } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import type { CourseProgress } from '../tools/courses';
import { useUnitChecks } from '../tools/unitCheckStorage';
import { useApp } from './AppContext';
import { CourseCard, CourseUnitRows } from './CourseCard';
import { CourseUnits } from './CourseUnits';
import { deckShortName } from './deckShortName';
import { Help, Loading, Screen, SECTION_GAP } from './kit';
import { SheetScroll } from './SheetScroll';
import { useCourses } from './useCourses';
import { useUnitLessons } from './useUnitLessons';

/**
 * A language's course in full: the unit under way on a card, with a row for everything in it on the sheet (CourseCard.tsx), then every unit
 * (CourseUnits.tsx). With `unitId` it is that unit's own page, from its row there. Today shows only a row that opens this.
 * A course has no settings of its own: what paces it (new cards a day, the daily goal, skill cards) is its deck's, so the
 * gear opens that deck's options, as the deck's own page does (DeckOverview.tsx).
 */
export function CourseScreen({ language, unitId }: { language: Language; unitId?: string }) {
  const router = useRouter();
  const courses = useCourses();
  const course = courses?.find((p) => p.language === language);
  const at = unitId && course ? course.units.findIndex((u) => u.unit.id === unitId) : -1;
  return (
    <Screen
      title={at >= 0 ? `Unit ${at + 1}` : `${LANGUAGES[language].name} course`}
      toolbar={course ? <Stack.Toolbar placement="right"><Stack.Toolbar.Button icon="gearshape" accessibilityLabel={`Options for "${deckShortName(course.deck)}"`} onPress={() => router.push({ pathname: '/deck-options', params: { deck: course.deck } })} /></Stack.Toolbar> : undefined}
    >
      {course ? <CourseBody course={course} at={at >= 0 ? at : undefined} />
        : !courses ? <Loading />
        : <SheetScroll><Help>This course isn't available.</Help></SheetScroll>}
    </Screen>
  );
}

/** One unit when `at` names it, else the unit under way and the list of them all. */
function CourseBody({ course, at }: { course: CourseProgress; at: number | undefined }) {
  const { reader } = useApp();
  const records = useUnitChecks();
  const index = at ?? course.current;
  const unitLessons = useUnitLessons(reader.api, course.language, () => (index === undefined ? undefined : course.units[index]));
  return (
    <SheetScroll gap={SECTION_GAP} top={<CourseCard course={course} index={index} records={records} />}>
      <CourseUnitRows course={course} index={index} records={records} unitLessons={unitLessons} />
      {at === undefined ? <CourseUnits course={course} records={records} lessons={unitLessons.lessons} /> : null}
    </SheetScroll>
  );
}
