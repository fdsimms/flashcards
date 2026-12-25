import { useRef, useState } from 'react';
import type { ReaderText } from '../../reader/api';
import { earQuestions, earResult, type EarQuestion, type EarResult } from '../../reader/byEar';
import type { CheckPicks } from '../../reader/check';

/** The reader's by-ear step (reader/byEar.ts): the questions once the text has been heard, then how they went. */
export function useByEar() {
  const [questions, setQuestions] = useState<EarQuestion[] | null>(null);
  const [result, setResult] = useState<EarResult | null>(null);
  // Lines played again while the questions are up come back here: the same questions stay.
  const asked = useRef<EarQuestion[] | null>(null);
  return {
    questions,
    result,
    /** Asks a text's questions; false for a text with none, whose words just show. */
    ask: (text: ReaderText): boolean => {
      if (!asked.current) {
        const found = earQuestions(text);
        if (!found.length) return false;
        asked.current = found;
        setQuestions(found);
      }
      return true;
    },
    answered: (picks: CheckPicks) => { if (asked.current) setResult(earResult(asked.current, picks)); },
    reset: () => { asked.current = null; setQuestions(null); setResult(null); },
  };
}
