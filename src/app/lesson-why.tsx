import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { isCountWord } from '../reader/picture/counted';
import { OnPaper } from '../ui/look';
import { LessonWhy } from '../ui/LessonWhy';

/** Why a counting word is the one to say, from Why? on the pad in a lesson (PadView.tsx). */
export default function LessonWhyRoute() {
  const { word } = useLocalSearchParams<{ word: string }>();
  return isCountWord(word) ? <OnPaper><LessonWhy word={word} /></OnPaper> : <Redirect href="/" />;
}
