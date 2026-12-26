import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { useApp } from '../ui/AppContext';
import { ConjugationPractice } from '../ui/ConjugationPractice';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { PRACTICE_PATH } from '../ui/tabPaths';

/** Practicing one verb group (`group`) of a tense with the verbs of `deck`, from Review. */
export default function ConjugationRoute() {
  const router = useRouter();
  const { repo } = useApp();
  const { language, tense, group, deck } = useLocalSearchParams<{ language: Language; tense: string; group: string; deck: string }>();
  return <OnTable><ConjugationPractice repo={repo} language={language} tense={tense} group={group} deck={deck} onDone={() => leaveScreen(router, PRACTICE_PATH)} /></OnTable>;
}
