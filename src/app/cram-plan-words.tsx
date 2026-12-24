import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { quickAddDecks } from '../reader/noteQueue';
import { spokenLanguage } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { CramPlanWords } from '../ui/cram/CramPlanWords';
import { OnTable } from '../ui/look';
import { useNoteQueue } from '../ui/useNoteQueue';

/** Planning the cram named by `id`, step 2: words and phrases to add, then back to its page; Suggest more opens Suggest in this screen's place. With `frames=1`, only the sentences from frames, from its words list. */
export default function CramPlanWordsRoute() {
  const router = useRouter();
  const { id, frames } = useLocalSearchParams<{ id: string; frames?: string }>();
  const { repo, reader, decks } = useApp();
  const queue = useNoteQueue(reader.api);
  const options = reader.settings ? quickAddDecks(reader.settings.decks, decks.map((d) => d.deck), spokenLanguage(reader.settings.language)) : [];
  return (
    <OnTable>
      <CramPlanWords
        repo={repo}
        api={reader.api}
        cramId={id}
        queue={async (language, entries) => {
          const deck = options.find((o) => o.language === language)?.deck;
          return deck ? queue.add(language, deck, entries) : undefined;
        }}
        framesOnly={frames === '1'}
        onDone={() => (frames === '1' ? router.back() : router.dismissTo({ pathname: '/cram', params: { id } }))}
        onMore={() => router.replace({ pathname: '/cram-suggest', params: { id } })}
      />
    </OnTable>
  );
}
