import { Redirect, useLocalSearchParams } from 'expo-router';
import React from 'react';
import { isKnownLanguage } from '../reader/languages';
import { useApp } from '../ui/AppContext';
import { Loading, Screen } from '../ui/kit';
import { OnTable } from '../ui/look';
import { ChannelPage } from '../ui/reader/VideoPages';
import { LESSONS_PATH } from '../ui/tabPaths';

/** A YouTube channel as a page (`id`), its videos read in `language` (the one it was followed in, or picked when its link was opened). */
export default function ChannelRoute() {
  const { reader } = useApp();
  const { id, language } = useLocalSearchParams<{ id?: string; language?: string }>();
  if (!reader.api) return <Redirect href="/read-settings" />;
  if (!id) return <Redirect href={LESSONS_PATH} />;
  const lang = language && isKnownLanguage(language) ? language : reader.settings?.language;
  if (!lang) return <OnTable><Screen title="Channel" largeTitle={false}><Loading /></Screen></OnTable>;
  // A new channel starts the page afresh.
  return <OnTable><ChannelPage key={id} api={reader.api} language={lang} id={id} /></OnTable>;
}
