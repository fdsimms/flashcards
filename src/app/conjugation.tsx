import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { useApp } from '../ui/AppContext';
import { ConjugationPractice } from '../ui/ConjugationPractice';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { PRACTICE_PATH } from '../ui/tabPaths';
import { useGrammarGlossing } from '../ui/useGrammarGlossing';

/** Practicing one verb group (`group`) of a tense with the verbs of `deck`, from Review, or from Practice forms with its lesson first (`lesson`). */
export default function ConjugationRoute() {
  const router = useRouter();
  const { repo, reader } = useApp();
  const glossing = useGrammarGlossing();
  const { language, tense, group, deck, lesson } = useLocalSearchParams<{ language: Language; tense: string; group: string; deck: string; lesson?: string }>();
  return <OnTable><ConjugationPractice repo={repo} language={language} tense={tense} group={group} deck={deck} lessonFirst={lesson ? { glossing: reader.api ? { api: reader.api, ...glossing } : undefined } : undefined} onDone={() => leaveScreen(router, PRACTICE_PATH)} /></OnTable>;
}
