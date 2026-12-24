import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { OnTable } from '../ui/look';
import { loadParticle } from '../ui/speakerPref';
import { quickAddDecks } from '../reader/noteQueue';
import { useApp } from '../ui/AppContext';
import { CramWords } from '../ui/cram/CramWords';
import { useNoteQueue } from '../ui/useNoteQueue';
import { useReviewQueued } from '../ui/useReviewQueued';
import { spokenLanguage } from '../reader/languages';

/** Add to the cram named by `id`, the field starting with `q` when given: a typed word or sentence is added as a phrase while Read & Listen is on. With `card=1` it makes a card for it instead, which needs a deck in the cram's language. */
export default function CramWordsRoute() {
  const { id, q, card } = useLocalSearchParams<{ id: string; q?: string; card?: string }>();
  const { repo, reader, decks } = useApp();
  const queue = useNoteQueue(reader.api);
  const review = useReviewQueued(queue.add);
  const api = reader.api;
  const options = reader.settings ? quickAddDecks(reader.settings.decks, decks.map((d) => d.deck), spokenLanguage(reader.settings.language)) : [];
  return (
    <OnTable>
      <CramWords
        repo={repo}
        id={id}
        initial={q}
        card={card === '1'}
        findWords={api ? async (language, text) => api.lessonWords(language, text, await loadParticle()) : undefined}
        queue={api ? async (language, entries) => {
          const deck = options.find((o) => o.language === language)?.deck;
          return deck ? queue.add(language, deck, entries) : undefined;
        } : undefined}
        queued={queue.queue?.items}
        // Saving in the note editor is the approval, and the note leaves the queue once it's saved.
        approve={api ? async (note) => {
          if (!(await review(note))) return false;
          await queue.remove(note.id);
          return true;
        } : undefined}
      />
    </OnTable>
  );
}
