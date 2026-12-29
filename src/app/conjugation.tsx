import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import type { Language } from '../reader/api';
import { useApp } from '../ui/AppContext';
import { ConjugationPractice } from '../ui/ConjugationPractice';
import { leaveScreen } from '../ui/leaveScreen';
import { OnTable } from '../ui/look';
import { PRACTICE_PATH } from '../ui/tabPaths';
import { useGrammarGlossing } from '../ui/useGrammarGlossing';

/** Practicing one verb group (`group`) of a tense with the verbs of `deck`, from Review, or from Practice forms with its lesson first (`lesson`). `card` and `step`: the Review card it counts as the review of. */
export default function ConjugationRoute() {
  const router = useRouter();
  const { repo, reader } = useApp();
  const glossing = useGrammarGlossing();
  const { language, tense, group, deck, lesson, card, step } = useLocalSearchParams<{ language: Language; tense: string; group: string; deck: string; lesson?: string; card?: string; step?: string }>();
  return <OnTable><ConjugationPractice repo={repo} language={language} tense={tense} group={group} deck={deck} card={card && step ? { cardId: card, stepId: step } : undefined} lessonFirst={lesson ? { glossing: reader.api ? { api: reader.api, ...glossing } : undefined } : undefined} onDone={() => leaveScreen(router, PRACTICE_PATH)} /></OnTable>;
}
