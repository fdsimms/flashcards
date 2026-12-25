import { useFocusEffect } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import type { Repo } from '../db/repo';
import type { Note } from '../core/types';
import type { Language } from '../reader/api';
import { conjugationTable, tableKey, tableTense } from '../tools/conjugationTables';
import { skillLanguageDeck } from '../tools/skills';
import type { Drill, EarDrill } from './SkillDrill';

/**
 * The card's drill with its tense's conjugation table, when it asks a tense that has one (conjugationTables.ts): the card
 * waits for the table to be practiced. What's been practiced is read again each time the screen comes back.
 */
export function useConjugationGate(
  repo: Repo,
  drill: Drill | EarDrill | undefined,
  deck: string | undefined,
  notes: Map<string, Note>,
  cards: Parameters<typeof conjugationTable>[1] | null | undefined,
  onPractice: ((language: Language, tense: string, deck: string) => void) | undefined,
): Drill | EarDrill | undefined {
  const [done, setDone] = useState<string[]>();
  // Kept in a ref: the route passes a new function each render, which mustn't rebuild the table each time.
  const openRef = useRef(onPractice);
  openRef.current = onPractice;
  const canPractice = !!onPractice;
  useFocusEffect(useCallback(() => {
    let live = true;
    // Unread, nothing waits: a card must never be stuck behind a setting that can't be read.
    repo.formTablesDone().then((keys) => { if (live) setDone(keys); }).catch(() => undefined);
    return () => { live = false; };
  }, [repo]));
  return useMemo(() => {
    if (!drill?.language || !done || !deck || !cards || !canPractice) return drill;
    const tense = tableTense(drill.step, drill.language);
    if (!tense) return drill;
    const from = skillLanguageDeck(deck);
    const table = conjugationTable(notes.values(), cards, from, drill.language, tense);
    if (!table) return drill;
    return { ...drill, table: { tense, table, waiting: !done.includes(tableKey(drill.language, tense)), open: () => openRef.current?.(drill.language, tense, from) } };
  }, [drill, done, deck, notes, cards, canPractice]);
}
