import { useMemo } from 'react';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { talkIsWaiting, talkNow, talkPlanDetail } from '../../reader/talk';
import type { PlanOffer } from '../../tools/plan';
import { useCanHear } from '../useCanHear';
import { useTalkState } from './useTalks';

/**
 * Today's One-minute talk in `language`, for Today's plan: what it's about and which day it is, whether it's
 * waiting, and whether it's done. Null when it can't be given (the phone doesn't hear the language), undefined
 * until that's known.
 */
export function useTalkToday(language: Language | null, day: string): (NonNullable<PlanOffer['talk']> & { done: boolean }) | null | undefined {
  const canHear = useCanHear(language ? LANGUAGES[language].speech : undefined);
  const state = useTalkState();
  return useMemo(() => {
    if (!language || canHear === false) return null;
    if (canHear === undefined || !state) return undefined;
    const now = talkNow(state, language, day);
    return { title: now.topic.title, detail: talkPlanDetail(now.day), waiting: talkIsWaiting(now, day), done: !!now.done };
  }, [language, canHear, state, day]);
}
