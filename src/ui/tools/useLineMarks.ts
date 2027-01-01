import { useCallback, useRef } from 'react';
import type { Api, Language, SituationFeedback } from '../../reader/api';
import { withDismissed, withWent } from '../../reader/notMistake';
import { sayNotAMistake } from '../NotAMistake';
import { keepFeedback } from './keepConversation';

export type FeedbackLine = SituationFeedback['lines'][number];

/**
 * Not a mistake on a line of How it went (src/reader/notMistake.ts): the line counts as right at once, a mistake from
 * before that it had started over is as the server says it is now, and the conversation kept on the phone says the same.
 */
export function useLineMarks({ api, language, feedback, at, onChange, onSaved }: {
  api: Api | null | undefined;
  language: Language;
  feedback: SituationFeedback | null;
  /** When the feedback came, which its conversation is kept under. */
  at: number | undefined;
  onChange: (feedback: SituationFeedback) => void;
  /** The server has it, so what the next conversation brings back may have changed. */
  onSaved: () => void;
}): (line: FeedbackLine, dismissed: boolean) => void {
  const now = useRef({ feedback, at, onChange, onSaved });
  now.current = { feedback, at, onChange, onSaved };
  return useCallback((line, dismissed) => {
    const id = line.correction;
    const mine = now.current.at;
    if (!api || id === undefined || mine === undefined) return;
    // Another conversation's feedback may be showing by the time the server answers.
    const change = (to: (f: SituationFeedback) => SituationFeedback) => {
      const { feedback: f, at: shown, onChange: put } = now.current;
      if (!f || shown !== mine) return;
      const next = to(f);
      if (next === f) return;
      now.current.feedback = next;
      put(next);
      void keepFeedback(mine, next);
    };
    change((f) => withDismissed(f, id, dismissed));
    void sayNotAMistake(api, language, { id, case: line.mistake?.case, governor: line.mistake?.governor }, dismissed).then((went) => {
      change((f) => (went ? withWent(f, went) : withDismissed(f, id, !dismissed)));
      if (went) now.current.onSaved();
    });
  }, [api, language]);
}
