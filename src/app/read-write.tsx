import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { isKnownLanguage } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { ReadWrite } from '../ui/reader/ReadWrite';
import { Loading, Screen } from '../ui/kit';
import { OnPaper } from '../ui/look';
import { leaveScreen } from '../ui/leaveScreen';
import { shareInbox } from '../ui/shareInbox';
import { LESSONS_PATH, READ_PATH } from '../ui/tabPaths';

/** Having a series, dialogue or story written or pasting a text of your own, from Read's + button, as a sheet; or adding a video or a podcast episode, from Listen's rows. `kind` skips the choice; `text`, `title` and `language` fill in Your own text (a photo's, from Read a photo); `language`, when given, is the language a podcast or a video starts in. */
export default function ReadWriteRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { kind, shared: sharedId, text, title, language } = useLocalSearchParams<{ kind?: string; shared?: string; text?: string; title?: string; language?: string }>();
  // Text shared from another app, opened here by useShareInbox: kept until it's added or cancelled.
  const shared = shareInbox.get(sharedId);
  if (!reader.api) return <Redirect href="/read-settings" />;
  // Your own text needs the reader's language, so a share opened at launch waits for its settings.
  if ((kind === 'own' || kind === 'video' || kind === 'podcast') && !reader.settings) return <OnPaper><Screen title="Your own text" largeTitle={false}><Loading /></Screen></OnPaper>;
  return (
    <OnPaper><ReadWrite
      api={reader.api}
      // Listen's Find and Add start in the language chip picked there.
      language={(kind === 'podcast' || kind === 'video') && language && isKnownLanguage(language) ? language : reader.settings?.language}
      kind={kind === 'series' || kind === 'dialogue' || kind === 'story' || kind === 'own' || kind === 'video' || kind === 'podcast' ? kind : undefined}
      shared={shared}
      // A photo's text from Read a photo, to keep as one of Your texts.
      prefill={kind === 'own' && text && language && isKnownLanguage(language) ? { text, title: title ?? '', language } : undefined}
      onDone={() => {
        if (shared) shareInbox.remove(shared.id);
        // A video lands on Listen, as does a show picked (its page opens over Listen).
        leaveScreen(router, kind === 'video' || kind === 'podcast' ? LESSONS_PATH : READ_PATH);
      }}
    /></OnPaper>
  );
}
