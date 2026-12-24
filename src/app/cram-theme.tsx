import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { talkOf } from '../core/cramThemes';
import { preparedLines, withRequest } from '../core/cram';
import { quickAddDecks } from '../reader/noteQueue';
import { rehearsalParams } from '../reader/situations';
import { useApp } from '../ui/AppContext';
import { CramThemeDetail } from '../ui/cram/CramThemeDetail';
import { keepThemes } from '../ui/cram/keepThemes';
import { OnTable } from '../ui/look';
import { cramsNow, saveCram } from '../ui/useCrams';
import { useNoteQueue } from '../ui/useNoteQueue';
import { spokenLanguage } from '../reader/languages';

/**
 * One of the ideas for the cram `id`, by its place in the list (`index`). Use keeps it on the cram and
 * opens the words step in place of the ideas (Back returns to the cram's page); a word to learn sent to
 * the note queue is shown on the cram as being written. Rehearse opens Situations on it, with its
 * questions for Claude to steer by.
 */
export default function CramThemeRoute() {
  const router = useRouter();
  const { id, index } = useLocalSearchParams<{ id: string; index: string }>();
  const { reader, decks, repo } = useApp();
  const queue = useNoteQueue(reader.api);
  const api = reader.api;
  if (!api) return <Redirect href="/read-settings" />;
  const options = reader.settings ? quickAddDecks(reader.settings.decks, decks.map((d) => d.deck), spokenLanguage(reader.settings.language)) : [];
  const cram = () => cramsNow().find((x) => x.id === id);
  return (
    <OnTable>
      <CramThemeDetail
        repo={repo}
        index={Number(index) || 0}
        decks={options}
        add={async (language, deck, entries) => {
          const sent = await queue.add(language, deck, entries);
          const now = cram();
          if (sent && now) await saveCram(repo, entries.reduce((c, e) => withRequest(c, { text: e.entry, english: e.meaning }), now));
          return sent;
        }}
        onRehearse={(language, theme, words) => router.push({ pathname: '/tool', params: rehearsalParams(language, theme.title, words, cram()?.register, preparedLines({ themes: [talkOf(theme)] })) })}
        onUse={async (theme, words) => {
          await keepThemes(repo, id, [theme], [words]);
          // The ideas and this one are both left for the words step, over the cram's page.
          router.dismissTo({ pathname: '/cram', params: { id } });
          router.push({ pathname: '/cram-plan-words', params: { id } });
        }}
      />
    </OnTable>
  );
}
