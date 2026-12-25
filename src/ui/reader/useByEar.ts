import { useRef, useState } from 'react';
import { earResult, type EarQuestion, type EarResult } from '../../reader/byEar';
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
    /** Asks the questions `find` picks, once; false when there are none, and the words just show. */
    ask: (find: () => EarQuestion[]): boolean => {
      if (!asked.current) {
        const found = find();
        if (!found.length) return false;
        asked.current = found;
        setQuestions(found);
      }
      return true;
    },
    /** How they went, which shows above the words. */
    answered: (picks: CheckPicks): EarResult | null => {
      const got = asked.current && earResult(asked.current, picks);
      setResult(got);
      return got;
    },
    reset: () => { asked.current = null; setQuestions(null); setResult(null); },
  };
}
