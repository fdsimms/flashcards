import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { collectionChanged } from '../core/collectionChanged';
import { earlierDeckToStudy, nextDeckToStudy } from '../core/deckTree';
import { languageOfDeck } from '../reader/practice';
import { ScrollView } from 'react-native';
import { useApp } from '../ui/AppContext';
import { EmptyDeckCard } from '../ui/EmptyDeckCard';
import { PageTitle, Screen } from '../ui/kit';
import { readable, space } from '../ui/theme';
import { OnTable } from '../ui/look';
import { lastStudiedDeck } from '../ui/lastDeck';
import { useReviewOpen } from '../ui/reviewOpen';
import { backToDecks } from '../ui/leaveScreen';
import { Review } from '../ui/Review';
import { useAddMinedWord } from '../ui/useAddMinedWord';
import { PlanNextSteps } from '../ui/PlanNextSteps';
import { useCardGlossing } from '../ui/useCardGlossing';
import { useReadWithWords } from '../ui/useReadWithWords';
import { markDeckTap } from '../ui/useAnswerTiming';

/** Studies the deck named by the `deck` parameter, and its subdecks. */
export default function ReviewRoute() {
  const router = useRouter();
  const { repo, sync, syncSettings, decks, collapse, openNoteEditor, undo, wanikani, reader: { settings: readerSettings, api: readerApi } } = useApp();
  const { deck } = useLocalSearchParams<{ deck: string }>();
  // The Home Screen's "Study" quick action opens the deck studied last (useHomeShortcuts).
  useEffect(() => { if (deck) lastStudiedDeck.save(deck); }, [deck]);
  // Leaving the app while here doesn't sync, so Undo still works on coming back (reviewOpen.ts).
  useReviewOpen();
  // Sync when leaving, however it's left: the Back button, the swipe, or Done. With when
  // the screen closed (out of view, or now), so a sync that brings nothing doesn't count the deck list
  // a second time when it has counted since (`recountAfterSync`).
  const syncRef = useRef(sync);
  syncRef.current = sync;
  const left = useRef(false);
  const outOfViewAt = useRef<number | undefined>(undefined);
  useEffect(() => {
    left.current = false;
    return () => { left.current = true; syncRef.current({ recountUnlessSince: outOfViewAt.current ?? Date.now() }); };
  }, []);
  // A Read & Listen language's deck: the session can end with a text practicing its words.
  // (`decks` is missing from a server older than the deck setting.)
  const language = readerSettings?.decks ? languageOfDeck(deck, readerSettings.decks) : null;
  const readWithWords = useReadWithWords();
  const practice = readerSettings?.decks && language ? {
    languageDeck: readerSettings.decks[language],
    // Unless this screen was left while it ran: then the text would open over whatever is in front.
    onRead: (words: string[]) => readWithWords(language, words, () => !left.current),
  } : undefined;
  // An example sentence's words, tapped for their meanings while Read & Listen is signed in.
  const glossing = useCardGlossing(repo);
  const addWord = useAddMinedWord();
  // Custom study raises limits from a screen over this one: the deck is loaded again when it closes.
  const [reloadKey, setReloadKey] = useState(0);
  const firstFocus = useRef(true);
  useFocusEffect(useCallback(() => {
    outOfViewAt.current = undefined;
    if (firstFocus.current) firstFocus.current = false;
    else setReloadKey((k) => k + 1);
    return () => { outOfViewAt.current = Date.now(); };
  }, []));
  // And when a sync changed the cards under it: another device's answers, or the sync at launch
  // finishing after the deck was opened. Answering from the copy loaded before would write over them.
  const changed = useSyncExternalStore(collectionChanged.subscribe, collectionChanged.get);
  // The deck list's counts are from when it was last shown, which is current for every other deck.
  const nextDeck = nextDeckToStudy(decks, collapse.collapsed, deck);
  // With nothing further down the list, offer the first earlier deck that still has cards.
  const earlierDeck = nextDeck ? undefined : earlierDeckToStudy(decks, collapse.collapsed, deck);
  // A filtered deck (Custom Study Session) holds no notes of its own, so "Add your first words" can't apply.
  const [filtered, setFiltered] = useState(false);
  useEffect(() => {
    let live = true;
    repo.listDeckParams().then((all) => { if (live) setFiltered(!!all.get(deck)?.filtered); }).catch(() => undefined);
    return () => { live = false; };
  }, [repo, deck, reloadKey]);
  // A deck with no cards yet (just made): what to do next, in place of "All done for now".
  if (!filtered && decks.find((r) => r.deck === deck)?.cards === 0) {
    return (
      <OnTable>
        <Screen>
          <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l }}>
            <PageTitle>{deck.split('::').pop() ?? deck}</PageTitle>
            <EmptyDeckCard deck={deck} />
          </ScrollView>
        </Screen>
      </OnTable>
    );
  }
  return (
    <OnTable>
    <Review
      repo={repo} deck={deck} onAnswered={wanikani.credit} agentFlags={!!syncSettings?.enabled} practice={practice} StepsList={PlanNextSteps} glossing={glossing} onAddWord={addWord} suggestHints={readerApi ? (q) => readerApi.mnemonics(q) : undefined} askAboutCard={readerApi ? (card, turns) => readerApi.askCard(card, turns) : undefined} fixFlaggedCard={readerApi ? (request) => readerApi.fixCard(request) : undefined} reloadKey={reloadKey + changed} onDone={() => backToDecks(router)} onEditNote={openNoteEditor} undoChange={undo.undoThis} recordChange={undo.record}
      nextDeck={nextDeck?.split('::').pop()}
      onNextDeck={nextDeck ? () => { markDeckTap(); router.replace({ pathname: '/review', params: { deck: nextDeck } }); } : undefined}
      earlierDeck={earlierDeck?.split('::').pop()}
      onEarlierDeck={earlierDeck ? () => { markDeckTap(); router.replace({ pathname: '/review', params: { deck: earlierDeck } }); } : undefined}
      onCustomStudy={() => router.push({ pathname: '/custom-study', params: { deck } })}
      onSkillCards={() => router.push({ pathname: '/skill-cards', params: { deck } })}
      onBrowse={() => router.push({ pathname: '/browse', params: { deck } })}
      onCardInfo={(card) => router.push({ pathname: '/card-info', params: { card } })}
      onSettings={() => router.push({ pathname: '/settings-page', params: { page: 'decks' } })}
      onPracticeForms={(language, tense, group, deck, card) => router.push({ pathname: '/conjugation', params: { language, tense, group, deck, ...(card ? { card: card.cardId, step: card.stepId } : {}) } })}
      onPracticeMisses={(request) => router.push({ pathname: '/tool', params: request.tool === 'hearing'
        ? { id: 'hearing', language: request.language, group: request.group }
        : { id: 'mixups', notes: JSON.stringify(request.noteIds), mode: request.mode, language: request.language } })}
    />
    </OnTable>
  );
}
