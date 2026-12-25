import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useMemo } from 'react';
import { isInDeck } from '../core/deckTree';
import { headword } from '../core/forms';
import type { Language } from '../reader/api';
import { cardsPerNote, entryKeys, heldKeys } from '../reader/newWords';
import { courseProgress, coursesIn, courseSuggestions } from '../tools/courses';
import { useApp } from '../ui/AppContext';
import { deckShortName } from '../ui/deckShortName';
import { useHeldWords } from '../ui/held';
import { OnTable } from '../ui/look';
import { SuggestedWords } from '../ui/reader/SuggestedWords';
import { loadSettledOnce } from '../ui/settledOnce';
import { useNoteQueue } from '../ui/useNoteQueue';
import { leaveScreen } from '../ui/leaveScreen';
import { READ_PATH } from '../ui/tabPaths';

/** Suggested words for a language deck running low on new cards, from Today's card or a finished session, or a language's first words (`first`, src/core/fromZero.ts), or from a course unit's page (`unit`). */
export default function ReadNewWordsRoute() {
  const router = useRouter();
  const { deck, language, perDay, first, unit } = useLocalSearchParams<{ deck: string; language: Language; perDay: string; first?: string; unit?: string }>();
  const { reader, repo } = useApp();
  const queue = useNoteQueue(reader.api);
  const held = useHeldWords();
  const heldForDeck = useMemo(() => heldKeys(held, deck ?? ''), [held, deck]);
  // Only reads: the note editor is the one place a note is saved (CLAUDE.md, Read & Listen).
  const loadDeck = useCallback(async () => {
    const [notes, cards] = await Promise.all([repo.listNotes(), repo.listCards()]);
    const once = await loadSettledOnce(repo, cards);
    const own = notes.filter((n) => isInDeck(n.deck, deck ?? ''));
    // The language's course, whichever of its decks this is (the Polski deck or one of its Tier subdecks). A deck
    // started from zero has no notes of the language yet, so its course is read on this deck: its first unit comes first.
    const course = coursesIn(notes, cards, once).find((p) => p.language === language) ?? (deck && language ? courseProgress(language, deck, notes, cards, once) : undefined);
    return { entries: entryKeys(own.map(headword), language), perNote: cardsPerNote(deck ?? '', notes, cards), course: courseSuggestions(course, { opened: unit }) };
  }, [repo, deck, language, unit]);
  if (!reader.api) return <Redirect href="/read-settings" />;
  if (!deck || !language) return <Redirect href="/" />;
  return (
    <OnTable>
      <SuggestedWords
        deck={deck}
        name={deckShortName(deck)}
        language={language}
        perDay={Number(perDay) || 1}
        tick={first ? Number(first) || undefined : undefined}
        unit={unit}
        api={reader.api}
        loadDeck={loadDeck}
        held={heldForDeck}
        onAdd={queue.add}
        onDone={() => leaveScreen(router, READ_PATH)}
      />
    </OnTable>
  );
}
