import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Keyboard, ScrollView, View } from 'react-native';
import { type Api, ApiError, type GlossLanguage, type PodcastShow } from '../../reader/api';
import { flaggedName, glossInfo, TEXT_LANGUAGE_ORDER } from '../../reader/languages';
import { followedIn, isLink, newEpisodesLabel, transcriptsLabel, unfollowed, type RememberedShow } from '../../reader/podcasts';
import { loadShows } from '../../reader/podcastStorage';
import { prefs } from '../../reader/storage';
import type { SharedItem } from '../../core/shareInbox';
import { failureText } from '../../core/failure';
import { LISTENING_PAGE, LISTENING_SETTING } from '../../core/serverCopy';
import { Button, ErrorNote, Field, Group, Help, NavRow, Screen, Select, Text } from '../kit';
import { readable, space, type, useTheme } from '../theme';
import { useKeyboardScroll } from '../useKeyboardScroll';
import { useOpenOnce } from '../useOpenOnce';
import { useFollowedShows } from './useFollowedShows';

/**
 * Finding a podcast to listen to with its transcript (docs/read-and-listen/architecture.md,
 * "Podcasts"; server/reader podcast.py): search Apple's directory, or paste a show's feed or an Apple
 * Podcasts link (or share one to Franki: `shared`, opened at once). Picking a show closes the sheet and
 * opens its page (`ShowPage`, the `show` route), where its episodes play and are read along with.
 * Followed shows are listed with a count of the new episodes with a transcript since each was last
 * opened; shows used before that aren't followed are kept on the phone (the last few). Off until
 * Settings, Reading and listening, Texts, videos and podcasts, Podcasts turns it on. `toolbar` is the sheet's Cancel.
 */
export function ReadPodcast({ api, language: readerLanguage, shared, toolbar, onDone }: { api: Api; language: GlossLanguage; shared?: SharedItem; toolbar: React.ReactNode; onDone: () => void }) {
  const [language, setLanguage] = useState<GlossLanguage>(readerLanguage);
  const [query, setQuery] = useState(shared?.url ?? shared?.text ?? '');
  const [results, setResults] = useState<PodcastShow[] | null>(null);
  const [remembered, setRemembered] = useState<RememberedShow[]>([]);
  const [busy, setBusy] = useState(false);
  const [footerHeight, setFooterHeight] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const name = glossInfo(language).name;
  const on = prefs().podcasts;

  // Shows used before, and the followed ones with how many new episodes with a transcript each has (useFollowedShows).
  const { followed, counts } = useFollowedShows(api, on);
  useEffect(() => {
    if (!on) return;
    let live = true;
    void loadShows().then((list) => { if (live) setRemembered(list); });
    return () => { live = false; };
  }, [on]);

  // Closes the sheet, then opens the show's page (a full screen isn't reliably shown over a sheet). A
  // double tap would leave twice, closing the screen under it too.
  const openShow = useOpenOnce((feed: string, lang: GlossLanguage) => {
    Keyboard.dismiss();
    onDone();
    router.push({ pathname: '/show', params: { feed, language: lang } });
  });

  // A link shared to Franki opens its show at once.
  useEffect(() => { if (on && shared && isLink(query)) openShow(query.trim(), language); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const search = async () => {
    const term = query.trim();
    if (!term || busy) return;
    if (isLink(term)) { openShow(term, language); return; }
    Keyboard.dismiss();
    setBusy(true);
    setError(null);
    try {
      setResults((await api.podcastSearch(language, term)).shows);
    } catch (e) {
      // An ApiError's message is written for a person (a failed connection is one); anything else is a bug, so its text goes last.
      setError(e instanceof ApiError ? e.message : failureText(e, { next: "Couldn't search for podcasts. Try again." }));
    } finally {
      setBusy(false);
    }
  };

  if (!on) {
    return (
      <Screen title="A podcast" largeTitle={false} toolbar={toolbar}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, gap: space.m }}>
          <Help>{`Listening to podcasts with their transcripts is off. Turn it on in ${LISTENING_SETTING}. Your server then asks Apple's podcast directory and a show's feed when you look for an episode.`}</Help>
          <Button label={`Open ${LISTENING_PAGE}`} variant="secondary" onPress={() => router.push('/read-listening')} />
        </ScrollView>
      </Screen>
    );
  }

  const footer = <Button label={isLink(query) ? 'Open' : 'Search'} onPress={search} busy={busy} busyLabel="Searching" disabled={!query.trim() || busy} />;

  return (
    <Screen title={`A ${name} podcast`} largeTitle={false} toolbar={toolbar} footer={footer} onFooterLayout={setFooterHeight}>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l + footerHeight + bottomPadding, gap: space.m }}
        keyboardShouldPersistTaps="handled"
        {...scrollProps}
      >
        {error ? <ErrorNote message={error} /> : null}
        <Select
          label="Language"
          options={TEXT_LANGUAGE_ORDER.map(flaggedName)}
          value={flaggedName(language)}
          onChange={(v) => { const picked = TEXT_LANGUAGE_ORDER.find((l) => flaggedName(l) === v); if (picked) setLanguage(picked); }}
        />
        <Field
          label="Find a show"
          placeholder="e.g. a show's name, or a link"
          value={query}
          onChangeText={setQuery}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          onSubmitEditing={search}
        />
        <Help>{`Search Apple's podcast directory, or paste a show's feed or an Apple Podcasts link. An episode with no transcript of its own can be transcribed by Azure, for its price.`}</Help>
        {results ? (
          results.length
            ? <ShowList title={`Results for "${query.trim()}"`} shows={results.map((s) => ({ ...s, detail: transcriptsLabel(s.transcripts) ?? s.author }))} onPick={(feed) => openShow(feed, language)} />
            : <Help>No shows matched. Try another name, or paste the show's feed.</Help>
        ) : null}
        {followedIn(followed, language).length ? (
          <ShowList title="Following" shows={followedIn(followed, language).map((s) => ({ ...s, detail: newEpisodesLabel(counts[s.feed] ?? 0) ?? s.author }))} onPick={(feed) => openShow(feed, language)} />
        ) : null}
        {unfollowed(remembered, followed).length ? (
          <ShowList title="Used before" shows={unfollowed(remembered, followed).map((s) => ({ ...s, detail: s.author }))} onPick={(feed) => openShow(feed, language)} />
        ) : null}
      </ScrollView>
    </Screen>
  );
}

function ShowList({ title, shows, onPick }: { title: string; shows: { feed: string; title: string; detail: string; artwork: string }[]; onPick: (feed: string) => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ ...type.overline, color: c.textTertiary }}>{title}</Text>
      <Group>
        {shows.map((s, i) => (
          <NavRow
            key={s.feed}
            first={i === 0}
            label={s.title}
            detail={s.detail}
            artwork={s.artwork}
            onPress={() => onPick(s.feed)}
          />
        ))}
      </Group>
    </View>
  );
}
