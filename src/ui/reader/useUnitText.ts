import { useState } from 'react';
import type { ReaderText } from '../../reader/api';
import type { EarResult } from '../../reader/byEar';
import { asksOf } from '../../reader/characterAsks';
import { checkScore, type CheckPicks, type CheckQuestion } from '../../reader/check';
import { spokenLanguage } from '../../reader/languages';
import { isUnitText } from '../../reader/unitText';
import { recordPart, type CheckPart } from '../../tools/unitCheck';
import { updateUnitChecks } from '../../tools/unitCheckStorage';

/**
 * The reader on a text written for a course unit (reader/unitText.ts): what its questions say of the unit's check, kept on
 * the phone as each part ends, and whether a character's questions are up (ReaderAsks.tsx). Nothing here grades a card.
 */
export function useUnitText(text: ReaderText | null, review: boolean) {
  const [asking, setAsking] = useState(false);
  const unit = text && isUnitText(text, review) ? text.unit : undefined;
  const language = spokenLanguage(text?.language);
  const record = (part: CheckPart, right: number, of: number) => {
    if (unit && language) void updateUnitChecks((r) => recordPart(r, language, unit, part, right, of, Date.now()));
  };
  return {
    on: !!unit,
    language,
    /** What its character asks, while it's being asked. */
    asks: asking && text ? asksOf(text) : null,
    /** The opening's questions, answered before the words showed: the check's Listening. */
    heard: (result: EarResult) => record('listen', result.right, result.asked),
    /** The questions on the rest, answered once it's read: its Reading. */
    read: (questions: CheckQuestion[], picks: CheckPicks) => record('read', checkScore(questions, picks).right, questions.length),
    /** Whether a character has questions to ask once the check is done. Not with no connection: their answers are checked by the server. */
    willAsk: (offline: boolean) => !!unit && !!language && !offline && !!text && !!asksOf(text),
    ask: () => setAsking(true),
    stopAsking: () => setAsking(false),
  };
}
