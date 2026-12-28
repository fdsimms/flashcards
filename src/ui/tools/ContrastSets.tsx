import React, { useEffect, useState } from 'react';
import { ScrollView } from 'react-native';
import { failureText } from '../../core/failure';
import { headword } from '../../core/forms';
import { nothing } from '../../core/ghost';
import { studiedNoteIds } from '../../core/progress';
import type { Language } from '../../reader/api';
import { aspectSentences } from '../../tools/aspectExamples';
import { contrastSetsFor, contrastTitle, setsKnown, type ContrastSet } from '../../tools/contrasts';
import { tenseVerbOf } from '../../tools/tenseCards';
import { Ghost, Real } from '../Ghost';
import { haptic } from '../haptics';
import { Chip, EmptyState } from '../kit';
import { space } from '../theme';
import type { ToolScreenProps } from './index';

/** What Similar words' two modes on Which word fits' sets share (SentenceMode.tsx, SortMode.tsx): the sets the learner can practice, and the chips that pick one. */

/**
 * A language's sets whose words are all studied, then the learner's own aspect examples (Russian, Polish), a set of one sentence
 * each. Null while they're read.
 */
export function useKnownSets(repo: ToolScreenProps['repo'], language: Language): { sets: ContrastSet[] | null; error: string | null; retry: () => void } {
  const [sets, setSets] = useState<ContrastSet[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loads, setLoads] = useState(0);
  useEffect(() => {
    let live = true;
    setError(null);
    setSets(null);
    (async () => {
      const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
      // Studied: a card of the note that isn't suspended has been answered (`studiedNoteIds`).
      const studied = studiedNoteIds(cards);
      const known = notes.filter((n) => studied.has(n.id));
      const own = aspectSentences(language, known.flatMap((n) => tenseVerbOf(n) ?? []));
      if (live) setSets([...setsKnown(contrastSetsFor(language), known.map(headword)), ...own]);
    })().catch((e) => { if (live) setError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, language, loads]);
  return { sets, error, retry: () => setLoads((n) => n + 1) };
}

export interface SetChip { id: string | undefined; label: string }
export const ALL_SETS: SetChip = { id: undefined, label: 'All sets' };
export const setChip = (s: ContrastSet): SetChip => ({ id: s.id, label: contrastTitle(s) });

/** The chips over the card: all the sets, or one of them. */
export function SetChips({ chips, only, onOnly }: { chips: SetChip[]; only: string | undefined; onOnly: (id: string | undefined) => void }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s }}>
      {chips.map((ch) => <Chip key={ch.id ?? 'all'} label={ch.label} selected={ch.id === only} onPress={() => { if (ch.id !== only) { haptic.select(); onOnly(ch.id); } }} />)}
    </ScrollView>
  );
}

/** The chips before the sets studied are known. */
export function SetChipsSkeleton({ language }: { language: Language }) {
  return (
    <Ghost quiet style={{ flexDirection: 'row', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s }}>
      <Real><Chip label={ALL_SETS.label} selected onPress={nothing} /></Real>
      {contrastSetsFor(language).slice(0, 3).map((s) => <Chip key={s.id} label={contrastTitle(s)} selected={false} onPress={nothing} />)}
    </Ghost>
  );
}

/** None of the language's sets has all its words studied. */
export function NoSetsReady({ language }: { language: Language }) {
  return <EmptyState icon="text.bubble" title="No sets ready yet" body={`A set comes up here once you've studied all of its words: ${contrastSetsFor(language).map(contrastTitle).join(', ')}.`} />;
}
