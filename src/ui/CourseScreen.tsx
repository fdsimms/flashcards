import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import type { CourseProgress } from '../tools/courses';
import { useUnitChecks } from '../tools/unitCheckStorage';
import { useApp } from './AppContext';
import { CourseCard } from './CourseCard';
import { CourseUnits } from './CourseUnits';
import { Help, Loading, Screen, SECTION_GAP } from './kit';
import { readable, space } from './theme';
import { useCourses } from './useCourses';
import { useUnitLessons } from './useUnitLessons';

/**
 * A language's course in full: the unit under way, with a row for everything in it (CourseCard.tsx), then every unit
 * (CourseUnits.tsx). With `unitId` it is that unit's own page, from its row there. Today shows only a row that opens this.
 */
export function CourseScreen({ language, unitId }: { language: Language; unitId?: string }) {
  const courses = useCourses();
  const course = courses?.find((p) => p.language === language);
  const at = unitId && course ? course.units.findIndex((u) => u.unit.id === unitId) : -1;
  return (
    <Screen title={at >= 0 ? `Unit ${at + 1}` : `${LANGUAGES[language].name} course`}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        {course ? <CourseBody course={course} at={at >= 0 ? at : undefined} /> : !courses ? <Loading /> : <View><Help>This course isn't available.</Help></View>}
      </ScrollView>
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
    <>
      <CourseCard course={course} index={index} records={records} unitLessons={unitLessons} />
      {at === undefined ? <CourseUnits course={course} records={records} lessons={unitLessons.lessons} /> : null}
    </>
  );
}
