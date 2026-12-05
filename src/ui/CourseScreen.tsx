import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { CourseCard } from './CourseCard';
import { Help, Screen } from './kit';
import { readable, space } from './theme';
import { useCourses } from './useCourses';

/** A language's course in full: the unit being learned, with a row for everything in it (CourseCard.tsx). Today shows only a row that opens this. */
export function CourseScreen({ language }: { language: Language }) {
  const course = useCourses().find((p) => p.language === language);
  return (
    <Screen title={`${LANGUAGES[language].name} course`}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: space.m }}>
        {course ? <CourseCard course={course} /> : <View><Help>This course isn't available.</Help></View>}
      </ScrollView>
    </Screen>
  );
}
