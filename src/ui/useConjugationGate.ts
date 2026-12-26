import { useMemo, useRef } from 'react';
import type { Note } from '../core/types';
import type { Language } from '../reader/api';
import { conjugationTable, tableKey, tableTense } from '../tools/conjugationTables';
import { skillLanguageDeck } from '../tools/skills';
import type { TableState } from '../tools/tableHolds';
import type { Drill, EarDrill } from './SkillDrill';

/**
 * The card's drill with its tense's conjugation table, when it asks a tense that has one (conjugationTables.ts): the card
 * waits for the table to be practiced, or is put off until tomorrow.
 */
export function useConjugationGate(
  tables: TableState | undefined,
  drill: Drill | EarDrill | undefined,
  deck: string | undefined,
  notes: Map<string, Note>,
  cards: Parameters<typeof conjugationTable>[1] | null | undefined,
  onPractice: ((language: Language, tense: string, deck: string) => void) | undefined,
  onPutOff: () => void,
): Drill | EarDrill | undefined {
  // Kept in a ref: the route passes a new function each render, which mustn't rebuild the table each time.
  const openRef = useRef(onPractice);
  openRef.current = onPractice;
  const canPractice = !!onPractice;
  const putOffRef = useRef(onPutOff);
  putOffRef.current = onPutOff;
  return useMemo(() => {
    if (!drill?.language || !tables || !deck || !cards || !canPractice) return drill;
    const tense = tableTense(drill.step, drill.language);
    if (!tense) return drill;
    const from = skillLanguageDeck(deck);
    const table = conjugationTable(notes.values(), cards, from, drill.language, tense);
    if (!table) return drill;
    return { ...drill, table: { tense, table, waiting: !tables.done.includes(tableKey(drill.language, tense)), open: () => openRef.current?.(drill.language, tense, from), putOff: () => putOffRef.current() } };
  }, [drill, tables, deck, notes, cards, canPractice]);
}
