import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { CourseScreen } from '../ui/CourseScreen';

/** A language's course in full (CourseCard.tsx), from its row on Today. */
export default function CourseRoute() {
  const { language } = useLocalSearchParams<{ language: Language }>();
  return <CourseScreen language={language} />;
}
