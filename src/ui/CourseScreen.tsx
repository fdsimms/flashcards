import { Stack, useRouter } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import type { CourseProgress } from '../tools/courses';
import { useUnitChecks } from '../tools/unitCheckStorage';
import { unitLead } from '../tools/unitStory';
import { useApp } from './AppContext';
import { CourseCard } from './CourseCard';
import { CourseUnitRows } from './CourseUnitRows';
import { CourseUnits } from './CourseUnits';
import { deckShortName } from './deckShortName';
import { Help, Loading, Screen, SECTION_GAP } from './kit';
import { SheetScroll } from './SheetScroll';
import { useCourses } from './useCourses';
import { useCourseStory } from './useCourseStory';
import { useUnitLessons } from './useUnitLessons';

/**
 * A language's course in full: the unit under way on a card with what to do next in it (CourseCard.tsx), a row for each part of
 * it on the sheet (CourseUnitRows.tsx), then every unit (CourseUnits.tsx). With `unitId` it is that unit's own page, from its row there. Today shows only a row that opens this.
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
  const story = useCourseStory(reader.api, course.language);
  const lesson = useUnitLessons(reader.api, course.language, index === undefined ? undefined : course.units[index]);
  const lead = index === undefined ? undefined : unitLead(course, index, records, story);
  return (
    <SheetScroll gap={SECTION_GAP} top={<CourseCard course={course} index={index} lead={lead} records={records} />}>
      <CourseUnitRows course={course} index={index} records={records} story={story} lesson={lesson} />
      {at === undefined ? <CourseUnits course={course} records={records} /> : null}
    </SheetScroll>
  );
}
