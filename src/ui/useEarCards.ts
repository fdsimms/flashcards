import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { skillsPausedIn } from '../anki/skillSettings';
import { failureText } from '../core/failure';
import type { Note } from '../core/types';
import { EAR_STEPS, earDraft, earSections, earStepOf, type EarSection } from '../tools/earTraining/cards';
import { useApp } from './AppContext';
import { skillCardInfo } from './skillCardInfo';

/** Every step on its way, for the lists while the cards are read. */
export const SAMPLE_EAR_SECTIONS: EarSection[] = earSections(EAR_STEPS.map((s) => ({ tags: earDraft(s).tags, suspended: false, started: true, settled: false, dueInDays: 4, percent: 50 })));

export interface EarCards {
  /** Ear training's notes; undefined until they've been read. */
  notes?: Note[];
  sections: EarSection[];
  /** Their deck's skill cards are paused. */
  paused: boolean;
  error: string | null;
  retry: () => void;
  /** Reads them again, after a change to them. */
  reload: () => void;
}

/** Ear training's cards and how each step is doing (Ear training, and a group's own steps), read again each time the screen comes back. */
export function useEarCards(): EarCards {
  const { repo, undo } = useApp();
  const [read, setRead] = useState<Pick<EarCards, 'notes' | 'sections' | 'paused'>>({ sections: [], paused: false });
  const [loads, setLoads] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const reload = useCallback(() => setLoads((n) => n + 1), []);
  useFocusEffect(reload);
  useEffect(() => {
    let live = true;
    (async () => {
      const [all, cards, params, settings, saved] = await Promise.all([repo.listNotes(), repo.listCards(), repo.listDeckParams(), repo.collectionSettings(), repo.ankiSkillSettings()]);
      const notes = all.filter((n) => earStepOf(n.tags));
      const info = await skillCardInfo(repo, { notes: new Map(notes.map((n) => [n.id, n])), cards, params, dayStartsAtHour: settings.dayStartsAtHour, now: new Date() });
      if (!live) return;
      setRead({ notes, sections: earSections(info), paused: notes.some((n) => skillsPausedIn(n.deck, saved)) });
      setError(null);
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, loads, undo.version]);
  const retry = () => { setError(null); reload(); };
  return { ...read, error, retry, reload };
}
