import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { CourseScreen } from '../ui/CourseScreen';
import { OnTable } from '../ui/look';

/** A language's course in full (CourseScreen.tsx), from its row on Today, or one unit of it (`unit`), from the course's list. */
export default function CourseRoute() {
  const { language, unit } = useLocalSearchParams<{ language: Language; unit?: string }>();
  return <OnTable><CourseScreen language={language} unitId={unit} /></OnTable>;
}
