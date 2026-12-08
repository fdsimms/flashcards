import { Redirect, Stack, useRouter } from 'expo-router';
import React, { useRef } from 'react';
import { steadyBuild, type SteadyCache } from '../../../core/steady';
import { spokenLanguage } from '../../../reader/languages';
import type { ListenPage } from '../../../reader/listenPages';
import { useApp } from '../../../ui/AppContext';
import { textMenu, useTextFont } from '../../../ui/textMenu';
import { LessonLanguageMenu } from '../../../ui/reader/LessonLanguageMenu';
import { ListenTab } from '../../../ui/reader/ListenTab';
import { useAppLanguage } from '../../../ui/useAppLanguage';
import { useNarrator } from '../../../ui/useNarrator';
import { useParticle } from '../../../ui/useParticle';

/**
 * The Listen tab (still the `lessons` route, so links to it keep working): Videos, Podcasts and
 * Lessons (audio lessons and Hear again) under a segmented control (ListenTab), in the app's one language
 * (useAppLanguage, shared with Practice and Read; docs/read-and-listen/architecture.md, "Read and
 * Listen tabs"). Made by Read & Listen's server, so it's there only while that's signed in. The
 * gear opens the settings of the page shown: Videos' or Podcasts' switch in Reading and listening
 * (scrolled to, as Settings' search does), or Audio lessons' page.
 */
const SETTINGS_LABELS: Record<ListenPage, string> = { videos: 'Video settings', podcasts: 'Podcast settings', lessons: 'Audio lesson settings' };

export default function LessonsRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const narrator = useNarrator();
  const particle = useParticle();
  const [saved, pick] = useAppLanguage();
  const text = useTextFont(saved ?? spokenLanguage(reader.settings?.language) ?? 'fr');
  const toolbarCache = useRef<SteadyCache<React.ReactNode>>({});
  if (!reader.api) return <Redirect href="/read-settings" />;
  const language = saved ?? spokenLanguage(reader.settings?.language) ?? 'fr';
  // Kept while what it shows is the same (src/core/steady.ts): the tab stays mounted under every pushed
  // screen and re-renders on each change to the shared state, and a new toolbar rebuilds its native header.
  const toolbar = (page: ListenPage | null) => steadyBuild(toolbarCache.current, {
    language, pick, text, page: (page === 'videos' || page === 'podcasts' ? page : 'lessons') as ListenPage,
    onSettings: () => (page === 'videos' || page === 'podcasts'
      ? router.push({ pathname: '/read-listening', params: { setting: page } })
      : router.push({ pathname: '/settings-page', params: { page: 'lessons' } })),
  }, (p) => (
    <>
      <LessonLanguageMenu language={p.language} onPick={p.pick} />
      <Stack.Toolbar placement="right">
        {textMenu(p.text)}
        <Stack.Toolbar.Button icon="gearshape" accessibilityLabel={SETTINGS_LABELS[p.page]} onPress={p.onSettings} />
      </Stack.Toolbar>
    </>
  ));
  return (
    <ListenTab
      api={reader.api}
      language={language}
      toolbar={toolbar}
      narrator={narrator}
      particle={particle}
      onOpen={(lesson) => router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } })}
    />
  );
}
