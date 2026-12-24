import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { useApp } from '../ui/AppContext';
import { ConjugationPractice } from '../ui/ConjugationPractice';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { PRACTICE_PATH } from '../ui/tabPaths';

/** Practicing the conjugation table of one tense (`language`, `tense`) with the verbs of `deck`, from Review. */
export default function ConjugationRoute() {
  const router = useRouter();
  const { repo } = useApp();
  const { language, tense, deck } = useLocalSearchParams<{ language: Language; tense: string; deck: string }>();
  return <OnTable><ConjugationPractice repo={repo} language={language} tense={tense} deck={deck} onDone={() => leaveScreen(router, PRACTICE_PATH)} /></OnTable>;
}
