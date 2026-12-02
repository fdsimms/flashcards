import { Redirect, Stack, useRouter } from 'expo-router';
import React from 'react';
import { ScrollView, View } from 'react-native';
import { LANGUAGES, spokenLanguage } from '../../../reader/languages';
import { lessonsOffered } from '../../../reader/lessons';
import { useApp } from '../../../ui/AppContext';
import { textMenu, useTextFont } from '../../../ui/textMenu';
import { Help, Screen } from '../../../ui/kit';
import { LessonLanguageMenu } from '../../../ui/reader/LessonLanguageMenu';
import { ListenMedia } from '../../../ui/reader/ListenMedia';
import { ReadLessons } from '../../../ui/reader/ReadLessons';
import { readable, space } from '../../../ui/theme';
import { useAppLanguage } from '../../../ui/useAppLanguage';
import { useNarrator } from '../../../ui/useNarrator';
import { useParticle } from '../../../ui/useParticle';

/**
 * The Listen tab (still the `lessons` route, so links to it keep working): videos, podcasts and
 * texts to hear again (ListenMedia) above the audio lessons, guided phrases to say aloud, in the
 * app's one language (useAppLanguage, shared with Practice and Read; docs/read-and-listen/architecture.md,
 * "Read and Listen tabs"). Made by Read & Listen's server, so it's there only while that's signed in.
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
  const media = <ListenMedia api={reader.api} language={language} />;
  if (!lessonsOffered(language)) {
    return (
      <Screen title="Listen" toolbar={toolbar}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingTop: space.m, paddingBottom: space.l, gap: space.l }}>
          {media}
          <View style={{ paddingHorizontal: space.l }}><Help>{`There are no audio lessons in ${LANGUAGES[language].name}. Choose another language from the flag at the top.`}</Help></View>
        </ScrollView>
      </Screen>
    );
  }
  return (
    <ReadLessons
      api={reader.api}
      language={language}
      toolbar={toolbar}
      header={media}
      narrator={narrator}
      particle={particle}
      onOpen={(lesson) => router.push({ pathname: '/read-lesson', params: { lesson: JSON.stringify(lesson) } })}
    />
  );
}
