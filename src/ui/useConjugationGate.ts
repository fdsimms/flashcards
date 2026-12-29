import { useMemo, useRef } from 'react';
import type { PracticeRecord } from '../core/forms';
import type { Card, Note } from '../core/types';
import type { Language } from '../reader/api';
import { groupLesson, lastTaught, type GroupLesson } from '../tools/conjugationTables';
import { lessonKind, type LessonKind } from '../tools/lessonKeys';
import { lessonIsReview } from '../tools/lessonReview';
import { skillLanguageDeck } from '../tools/skills';
import type { TableState } from '../tools/tableHolds';
import { cardLesson } from '../tools/verbLessons';
import { ownVerb, type OwnVerb } from '../tools/verbOnItsOwn';
import { groupKey, ownKey, stepTenses, studiedVerbs, teachingIn } from '../tools/verbTeaching';
import type { Drill, EarDrill } from './SkillDrill';

/** A skill card a lesson was opened from. */
export interface LessonCard { cardId: string; stepId: string }

/** What a card that asks verbs, or nouns and adjectives by case, has to do with their lessons (verbTeaching.ts). */
export interface CardVerbs {
  /** The group the card waits for, or with none to wait for, the one practiced last, for its lesson opened again. */
  lesson?: GroupLesson;
  /** The card shows `lesson` and asks nothing until it has been practiced, or put off until tomorrow. */
  waiting: boolean;
  /** `card`: the card waiting for it, whose review the practice is to count as. */
  open: (lesson: GroupLesson, card?: LessonCard) => void;
  putOff: () => void;
  /** A verb of no group whose table is still to be shown before its first question. */
  own: (noteId: string, tense: string) => OwnVerb | undefined;
  /** Its table was shown. */
  shown: (verbs: readonly { noteId: string; tense: string }[]) => void;
}

/** The card's drill asking only the forms taught so far, with the lesson it waits for. */
export function useConjugationGate({ tables, shown, picks, drill, deck, notes, cards, practice, onPractice, onPutOff, onShown }: {
  tables: TableState | null | undefined;
  /** The verbs on their own already shown (`ownKey`). */
  shown: readonly string[];
  /** The groups cards teach today (`heldForLessons`). */
  picks: ReadonlySet<string> | undefined;
  drill: Drill | EarDrill | undefined;
  deck: string | undefined;
  notes: Map<string, Note>;
  cards: readonly Card[] | null | undefined;
  practice: readonly PracticeRecord[];
  onPractice: ((language: Language, tense: string, group: string, deck: string, card?: LessonCard) => void) | undefined;
  onPutOff: (kind: LessonKind) => void;
  onShown: (keys: readonly string[]) => void;
}): Drill | EarDrill | undefined {
  // Kept in a ref: the route passes new functions each render, which mustn't work the lesson out again each time.
  const acts = useRef({ onPractice, onPutOff, onShown });
  acts.current = { onPractice, onPutOff, onShown };
  const from = deck && skillLanguageDeck(deck);
  // Only a card that asks verbs needs the deck's, which are read from every note.
  const asksVerbs = !!onPractice && !!drill?.language && (drill.step.group === 'verbs' || drill.step.group === 'nouns' || stepTenses(drill.step, drill.language).length > 0);
  const studied = useMemo(() => (asksVerbs && from && cards ? studiedVerbs(notes.values(), cards, from) : undefined), [asksVerbs, from, notes, cards]);
  // By what's in it: Review makes a new set each time its queue is built, which mustn't draw the card's questions again.
  const picked = [...(picks ?? [])].join('\n');
  return useMemo(() => {
    if (!drill?.language || !tables || !from || !studied) return drill;
    const { language } = drill;
    const teaching = teachingIn(language, studied, [...tables.done, ...shown], practice);
    const found = cardLesson(drill, teaching);
    if (!found) return drill;
    const { next } = found;
    const waits = !!next && (found.blocked || picked.split('\n').includes(groupKey(language, next.tense, next.group)));
    const taught = found.tenses.flatMap((tense) => { const group = lastTaught(teaching, tense); return group ? [{ tense, group }] : []; })[0];
    const toShow = waits ? next : taught;
    const lesson = toShow && groupLesson(teaching, toShow.tense, toShow.group);
    const lessons: CardVerbs = {
      lesson,
      waiting: waits && !!lesson,
      open: ({ tense, group }, card) => acts.current.onPractice?.(language, tense, group.id, from, card && lessonIsReview(drill.step, language, tense) ? card : undefined),
      putOff: () => { if (toShow) acts.current.onPutOff(lessonKind(toShow.tense)); },
      own: (noteId, tense) => {
        const verb = drill.verbs?.find((v) => v.noteId === noteId) ?? teaching.verb(noteId);
        return verb && ownVerb(teaching, verb, tense);
      },
      shown: (list) => acts.current.onShown(list.map((v) => ownKey(language, v.tense, v.noteId))),
    };
    return { ...found.drill, lessons };
  }, [drill, tables, shown, picked, from, studied, practice]);
}
