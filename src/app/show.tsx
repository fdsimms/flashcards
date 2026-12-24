import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { isKnownLanguage } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { Loading, Screen } from '../ui/kit';
import { OnTable } from '../ui/look';
import { ShowPage } from '../ui/reader/ShowPage';
import { LESSONS_PATH } from '../ui/tabPaths';

/**
 * A podcast show as a page: `feed` is its feed or an Apple Podcasts link, `language` the one its
 * episodes are read in (the one it was followed in, or picked when it was found), and `guid` (with
 * `at`, seconds in) the episode Now Playing's button asks for.
 */
export default function ShowRoute() {
  const { reader } = useApp();
  const { feed, language, guid, at } = useLocalSearchParams<{ feed?: string; language?: string; guid?: string; at?: string }>();
  if (!reader.api) return <Redirect href="/read-settings" />;
  if (!feed) return <Redirect href={LESSONS_PATH} />;
  const lang = language && isKnownLanguage(language) ? language : reader.settings?.language;
  if (!lang) return <OnTable><Screen title="Podcast" largeTitle={false}><Loading /></Screen></OnTable>;
  // A new show starts the page afresh.
  return <OnTable><ShowPage key={`${feed}:${guid ?? ''}`} api={reader.api} language={lang} feed={feed} guid={guid || undefined} at={Number(at) > 0 ? Number(at) : undefined} /></OnTable>;
}
