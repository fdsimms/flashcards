import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useMemo } from 'react';
import { ghostWords, nothing } from '../core/ghost';
import { languageKey, languageName } from '../core/voices';
import { LANGUAGES } from '../reader/languages';
import { quickAddDecks } from '../reader/noteQueue';
import { useApp } from '../ui/AppContext';
import { Loading, Screen } from '../ui/kit';
import { deckForShare, shareSource, sharedWords } from '../core/shareInbox';
import { leaveScreen } from '../ui/leaveScreen';
import { OnPaper } from '../ui/look';
import { shareInbox } from '../ui/shareInbox';
import { QuickAdd, type QuickAddDeck } from '../ui/QuickAdd';
import { lastQuickAddDeck } from '../ui/lastDeck';
import { DECKS_PATH } from '../ui/tabPaths';
import { useNoteQueue } from '../ui/useNoteQueue';
import { useQuickAddNotes, type QuickCollection } from '../ui/useQuickAddNotes';

/** What Quick add is drawn with until the decks are read. */
const NO_NOTES: QuickCollection = { decks: [], plainType: () => ({ model: '', word: ghostWords(8), meaning: ghostWords(8), start: {} }), speechTagOf: () => undefined, inDeck: () => undefined };

/**
 * Quick add, as a sheet from the Decks header's +, a deck's long-press menu (`deck`) or the Home Screen
 * quick action, or with words shared from another app (`shared`, useShareInbox) or typed into the pull-down search (`words`). A Read & Listen language's deck, while it's on, sends words to the note queue for
 * Claude to fill in; every other deck saves each word and its meaning as a note.
 */
export default function QuickAddRoute() {
  return <OnPaper><QuickAddSheet /></OnPaper>;
}

function QuickAddSheet() {
  const router = useRouter();
  const { deck: asked, shared: sharedId, words } = useLocalSearchParams<{ deck?: string; shared?: string; words?: string }>();
  // Words shared from another app, opened here by useShareInbox: kept until they're added or cancelled.
  const shared = shareInbox.get(sharedId);
  // The words to start with: what was shared, or what the pull-down search had typed.
  const given = shared?.text ?? words;
  const { reader, openNoteEditor } = useApp();
  const queue = useNoteQueue(reader.api);
  const notes = useQuickAddNotes();
  const last = lastQuickAddDeck.use();
  const collection = notes.collection;

  const decks = useMemo<QuickAddDeck[]>(() => {
    if (!collection) return [];
    const claude = reader.api ? quickAddDecks(reader.settings?.decks, collection.decks) : [];
    return collection.decks.map((deck) => {
      const language = claude.find((d) => d.deck === deck)?.language;
      if (language) return { deck, filled: true, speechTag: LANGUAGES[language].speech, languageName: LANGUAGES[language].name };
      const speechTag = collection.speechTagOf(deck);
      return { deck, filled: false, speechTag, languageName: speechTag ? languageName(languageKey(speechTag)) : undefined };
    });
  }, [collection, reader.api, reader.settings?.decks]);

  // Read & Listen's settings say which decks Claude fills in, so wait for them while it's on.
  const loading = !collection || last === undefined || (reader.api && !reader.settings);
  if (notes.problem || (!loading && !decks.length)) {
    return (
      <Screen title="Quick add" largeTitle={false}>
        <Loading error={notes.problem ?? 'There are no decks to add to yet. Make one on the deck list first.'} onRetry={notes.problem ? notes.retry : undefined} />
      </Screen>
    );
  }
  const done = () => {
    if (shared) shareInbox.remove(shared.id);
    leaveScreen(router, DECKS_PATH);
  };
  if (loading) {
    return (
      <QuickAdd
        key="loading"
        loading
        decks={[{ deck: ghostWords(12), filled: !!reader.api }]}
        initial={ghostWords(12)}
        initialWords={given ? sharedWords(given) : undefined}
        note={shared ? `${shareSource(shared)}.` : undefined}
        collection={NO_NOTES}
        onQueue={async () => undefined}
        onSave={async () => ({ saved: 0, refused: [] })}
        onLookUp={reader.api ? async () => [] : undefined}
        onOpenNote={nothing}
        onDone={done}
      />
    );
  }
  const has = (d: string | null | undefined) => (d && decks.some((x) => x.deck === d) ? d : undefined);
  const initial = has(asked) ?? has(given ? deckForShare(decks, given, last ?? undefined) : undefined) ?? has(last) ?? decks.find((d) => d.filled)?.deck ?? decks[0].deck;
  const languageOf = (deck: string) => quickAddDecks(reader.settings?.decks, [deck])[0]?.language;
  const api = reader.api;

  return (
    <QuickAdd
      decks={decks}
      initial={initial}
      initialWords={given ? sharedWords(given) : undefined}
      note={shared ? `${shareSource(shared)}.` : undefined}
      collection={collection}
      onQueue={async (deck, words) => {
        const language = languageOf(deck);
        return language ? queue.add(language, deck, words.map((w) => ({ entry: w.entry, meaning: w.meaning }))) : undefined;
      }}
      onSave={notes.save}
      onLookUp={api ? async (deck, meaning) => {
        const language = languageOf(deck);
        return language ? api.lookUpWords(language, meaning) : [];
      } : undefined}
      onOpenNote={(noteId) => openNoteEditor({ noteId }, (result) => { if (result && !('cardsChanged' in result)) notes.retry(); })}
      onDeckChosen={lastQuickAddDeck.save}
      onDone={done}
    />
  );
}
