import { useEffect } from 'react';
import { Alert } from 'react-native';
import { settleOwedAnkiAnswers, settleOwedRefresh } from '../anki/owedService';
import { refreshFromKeptCollection } from '../anki/transfer';
import { collectionChanged } from '../core/collectionChanged';
import { NOT_IN_ANKI } from '../core/failure';
import { ankiWrites } from '../core/writeQueue';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';

/**
 * At launch, writes the answers a run before this one left owed to the Anki collection
 * (src/anki/owedAnswers.ts). Queued where Review queues its own, so everything that waits for the
 * answers to be written (`reviewWrites.idle()`: the launch sync, the deck list's counts) waits for
 * these too. Then, if that run was closed before its last sync's changes reached Franki's decks, they're
 * read in (`settleOwedRefresh`) and `reload` counts the decks again. Called by AppContext before its first sync.
 */
export function useOwedAnswers(repo: (Repo & AnkiLink) | null, reload: () => Promise<void>) {
  useEffect(() => {
    if (!repo) return;
    void ankiWrites.add(async () => {
      const refused = await settleOwedAnkiAnswers(repo).catch(() => 0);
      if (refused) {
        Alert.alert(
          refused === 1 ? "Couldn't save an answer for Anki" : `Couldn't save ${refused} answers for Anki`,
          `${refused === 1 ? 'It was' : 'They were'} given before Franki was last closed. ${refused === 1 ? NOT_IN_ANKI : "They're saved in Franki but won't reach Anki."}`,
        );
      }
      // A failure leaves it owed: the next sync, or the next launch, tries again and a sync says why.
      if (await settleOwedRefresh(repo, () => refreshFromKeptCollection(repo)).catch(() => false)) {
        collectionChanged.bump();
        void reload(); // Not awaited: it waits for this queue.
      }
    });
  }, [repo]); // eslint-disable-line react-hooks/exhaustive-deps
}
