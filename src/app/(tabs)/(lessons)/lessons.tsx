import { Redirect, Stack, useRouter } from 'expo-router';
import React from 'react';
import { spokenLanguage } from '../../../reader/languages';
import { useApp } from '../../../ui/AppContext';
import { textMenu, useTextFont } from '../../../ui/textMenu';
import { LessonLanguageMenu } from '../../../ui/reader/LessonLanguageMenu';
import { ListenTab } from '../../../ui/reader/ListenTab';
import { useAppLanguage } from '../../../ui/useAppLanguage';
import { useNarrator } from '../../../ui/useNarrator';
import { useParticle } from '../../../ui/useParticle';

/**
 * The Listen tab (still the `lessons` route, so links to it keep working): audio lessons and Hear
 * again, and videos and podcasts on a second page (ListenTab), in the app's one language
 * (useAppLanguage, shared with Practice and Read; docs/read-and-listen/architecture.md, "Read and
 * Listen tabs"). Made by Read & Listen's server, so it's there only while that's signed in.
 */
export default function LessonsRoute() {
  const router = useRouter();
  const { reader } = useApp();
  const narrator = useNarrator();
  const [particle] = useParticle();
  const [saved, pick] = useAppLanguage();
  const text = useTextFont(saved ?? spokenLanguage(reader.settings?.language) ?? 'fr');
  if (!reader.api) return <Redirect href="/read-settings" />;
  const language = saved ?? spokenLanguage(reader.settings?.language) ?? 'fr';
  const toolbar = (
    <>
      <LessonLanguageMenu language={language} onPick={pick} />
      <Stack.Toolbar placement="right">
        {textMenu(text)}
        <Stack.Toolbar.Button icon="gearshape" accessibilityLabel="Audio lesson settings" onPress={() => router.push({ pathname: '/settings-page', params: { page: 'lessons' } })} />
      </Stack.Toolbar>
    </>
  );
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
