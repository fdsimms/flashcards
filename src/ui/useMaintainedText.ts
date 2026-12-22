import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { dayWord, easyTextOn, nextEasyText } from '../core/maintaining';
import { addDays } from '../core/vacation';
import type { Api, Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { minutesFor } from '../reader/shelf';
import { easyTextInput, easyTextItem, type PlanItem } from '../tools/plan';
import { loadPlan, subscribePlan, updatePlanState, type Plan } from '../tools/planStorage';
import { useApp } from './AppContext';
import { useMaintaining } from './maintainingPref';
import { useStudyDay } from './useStudyDay';

/** Today's plan's settings and days, following each change; undefined until read. */
export function usePlan(): Plan | undefined {
  const [plan, setPlan] = useState<Plan>();
  useEffect(() => {
    let live = true;
    const read = () => { void loadPlan().then((p) => { if (live) setPlan({ ...p }); }); };
    read();
    const stop = subscribePlan(read);
    return () => { live = false; stop(); };
  }, []);
  return plan;
}

/** Whether maintained languages get their easy text: Read & Listen is on, and Today's plan with An easy text to listen to in it. */
export const easyTextsOn = (api: unknown, plan: Plan | undefined): boolean => !!api && !!plan?.prefs.on && plan.prefs.kinds.ear;

/** The decks Read & Listen writes texts from: a language with none has no easy text to come. */
function useReaderRows() {
  const { decks, reader } = useApp();
  const chosen = reader.settings?.decks;
  return useMemo(() => {
    const known = new Set<string>(Object.values(chosen ?? {}));
    return decks.filter((d) => known.has(d.deck));
  }, [decks, chosen]);
}

/**
 * The easy text of a language being maintained, for Today's plan (src/core/maintaining.ts says which language's turn
 * it is): an item of its own beside the day's plan, which is in a language being learned. The server is asked for it
 * when its turn has come, and the day before so it's written by then. It's kept for the day once there is one, so it
 * holds still, stays checked off, and isn't asked for again. Out of reach, or with none written yet, it's asked for
 * again the next time the screen is shown.
 */
export function useMaintainedText(api: Pick<Api, 'earText'> | null | undefined, plan: Plan | undefined, day: string, dayStartsAtHour: number, quiet: boolean): PlanItem | undefined {
  const rows = useReaderRows();
  const maintaining = useMaintaining();
  const input = useMemo(
    () => (maintaining?.size && plan ? easyTextInput(maintaining, plan.state, rows, dayStartsAtHour) : undefined),
    [maintaining, plan, rows, dayStartsAtHour],
  );
  const wanted = input && easyTextsOn(api, plan) ? input : undefined;
  const kept = plan?.state.easy?.day === day && maintaining?.has(plan.state.easy.language) ? plan.state.easy : undefined;
  const due = wanted && !quiet && !kept ? easyTextOn(wanted, day)?.language : undefined;
  const tomorrow = wanted ? easyTextOn(wanted, addDays(day, 1))?.language : undefined;
  const early = tomorrow !== due && tomorrow !== kept?.language ? tomorrow : undefined;
  const asked = useRef('');
  useFocusEffect(useCallback(() => {
    if (!api) return;
    if (early && asked.current !== `${day}|${early}`) {
      asked.current = `${day}|${early}`;
      api.earText(early).catch(() => { asked.current = ''; });
    }
    if (!due) return;
    let live = true;
    api.earText(due).then((text) => {
      if (live && text) void updatePlanState((s) => ({ ...s, easy: { day, language: due, id: text.id, title: text.title, minutes: minutesFor(text.lines) } }));
    }, () => undefined);
    return () => { live = false; };
  }, [api, due, early, day]));
  return useMemo(() => (kept && easyTextsOn(api, plan) ? easyTextItem(kept, LANGUAGES[kept.language].name) : undefined), [kept, api, plan]);
}

/** "Next easy text: Polish, Friday.", for the maintained decks on the Decks tab; undefined with none to come. */
export function useNextEasyText(): string | undefined {
  const { reader } = useApp();
  const rows = useReaderRows();
  const plan = usePlan();
  const maintaining = useMaintaining();
  const day = useStudyDay(reader.dayStartsAtHour);
  return useMemo(() => {
    if (!maintaining?.size || !plan || !easyTextsOn(reader.api, plan)) return undefined;
    const next: { language: Language; day: string } | null = nextEasyText(easyTextInput(maintaining, plan.state, rows, reader.dayStartsAtHour), day);
    return next ? `Next easy text: ${LANGUAGES[next.language].name}, ${dayWord(next.day, day)}.` : undefined;
  }, [maintaining, plan, rows, reader.api, reader.dayStartsAtHour, day]);
}
