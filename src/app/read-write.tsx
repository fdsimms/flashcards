import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { isKnownLanguage } from '../reader/languages';
import { parseFollowKey } from '../reader/videoFollows';
import { useApp } from '../ui/AppContext';
import { ReadWrite } from '../ui/reader/ReadWrite';
import { Loading, Screen } from '../ui/kit';
import { leaveScreen } from '../ui/leaveScreen';
import { shareInbox } from '../ui/shareInbox';
import { LESSONS_PATH, READ_PATH } from '../ui/tabPaths';

/** Having a series, dialogue or story written or pasting a text of your own, from Read's + button, as a sheet; or adding a video or a podcast episode, from Listen's rows. `kind` skips the choice; `text`, `title` and `language` fill in Your own text (a photo's, from Read a photo); `feed` opens a podcast (a followed one, or a link's: franki://podcast), and `language`, when given, is the language a podcast or a video starts in, and with `guid` (and `at`, seconds in) that episode, from Now Playing's Read along; `follow` (`channel:UC...`) opens a followed YouTube channel or playlist, from Listen. */
export default function ReadWriteRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const { kind, shared: sharedId, text, title, language, feed, guid, at, follow } = useLocalSearchParams<{ kind?: string; shared?: string; text?: string; title?: string; language?: string; feed?: string; guid?: string; at?: string; follow?: string }>();
  // Text shared from another app, opened here by useShareInbox: kept until it's added or cancelled.
  const shared = shareInbox.get(sharedId);
  if (!reader.api) return <Redirect href="/read-settings" />;
  // Your own text needs the reader's language, so a share opened at launch waits for its settings.
  if ((kind === 'own' || kind === 'video' || kind === 'podcast') && !reader.settings) return <Screen title="Your own text" largeTitle={false}><Loading /></Screen>;
  return (
    <ReadWrite
      api={reader.api}
      // An episode's Read along looks for its text in the language its show was opened in, a link to a
      // show (franki://podcast, a dundundun task) names the language its episodes are read in, a
      // followed channel or playlist opens in the language it was followed in, and Listen's Find and
      // Add start in the language chip picked there.
      language={(kind === 'podcast' || kind === 'video') && language && isKnownLanguage(language) ? language : reader.settings?.language}
      kind={kind === 'series' || kind === 'dialogue' || kind === 'story' || kind === 'own' || kind === 'video' || kind === 'podcast' ? kind : undefined}
      shared={shared}
      // A photo's text from Read a photo, to keep as one of Your texts.
      prefill={kind === 'own' && text && language && isKnownLanguage(language) ? { text, title: title ?? '', language } : undefined}
      feed={kind === 'podcast' ? feed || undefined : undefined}
      episode={kind === 'podcast' && feed && guid ? { guid, at: Number(at) > 0 ? Number(at) : undefined } : undefined}
      follow={kind === 'video' && follow ? parseFollowKey(follow) ?? undefined : undefined}
      onDone={() => {
        if (shared) shareInbox.remove(shared.id);
        // A video or an episode lands on Listen.
        leaveScreen(router, kind === 'video' || kind === 'podcast' ? LESSONS_PATH : READ_PATH);
      }}
    />
  );
}
