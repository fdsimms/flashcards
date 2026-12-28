import React from 'react';
import { AnswerLanguages } from '../ui/AnswerLanguages';
import { useApp } from '../ui/AppContext';
import { OnTable } from '../ui/look';

/** Settings > Decks and cards > Languages to ask: which languages Answer before you see it applies to. */
export default function AnswerLanguagesRoute() {
  const { repo, decks } = useApp();
  return <OnTable><AnswerLanguages repo={repo} decks={decks} /></OnTable>;
}
