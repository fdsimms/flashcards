import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { Api, AudioLesson, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { lessonsOffered, type Particle } from '../../reader/lessons';
import { Help, Screen, Segments } from '../kit';
import { readable, space } from '../theme';
import { ListenWatch, useListenMedia } from './ListenMedia';
import { ReadLessons } from './ReadLessons';
import { ReadListenAgain } from './ReadListenAgain';

type Page = 'lessons' | 'watch';

/**
 * The Listen tab (the `lessons` route holds the header; docs/read-and-listen/architecture.md, "Read
 * and Listen tabs"): two pages under a segmented control, Lessons (the Hear again card for texts from
 * your reading, then the audio lessons) and Watch & listen (shows followed, videos and podcast
 * episodes). The control shows only while Videos or Podcasts is on (Settings, Reading and
 * listening), since Lessons is the whole tab otherwise. It opens on Lessons. A language with no
 * audio lessons shows the Watch page alone, under the Hear again card.
 */
export function ListenTab({ api, language, toolbar, narrator, particle, onOpen }: {
  api: Api;
  language: Language;
  toolbar: React.ReactNode;
  narrator: string;
  particle: Particle;
  onOpen: (lesson: AudioLesson) => void;
}) {
  const router = useRouter();
  const media = useListenMedia(api, language);
  const [chosen, setChosen] = useState<Page>('lessons');
  const offered = lessonsOffered(language);
  // The page shown: Lessons unless the control is there and Watch was picked, or Lessons has nothing for this language.
  const page: Page = !offered ? 'watch' : media.any ? chosen : 'lessons';
  const again = (
    <ReadListenAgain
      api={api}
      onPlay={([first, ...rest]) => router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'past', text: first, listen: rest }) } })}
    />
  );
  const segments = offered && media.any ? (
    <Segments<Page>
      options={[{ value: 'lessons', label: 'Lessons' }, { value: 'watch', label: 'Watch & listen' }]}
      value={page}
      onChange={setChosen}
    />
  ) : null;

  if (!offered) {
    return (
      <Screen title="Listen" toolbar={toolbar}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, gap: space.l }}>
          {again}
          <View style={{ marginHorizontal: -space.l }}><ListenWatch media={media} /></View>
          <Help>{`There are no audio lessons in ${LANGUAGES[language].name}. Choose another language from the flag at the top.`}</Help>
        </ScrollView>
      </Screen>
    );
  }
  return (
    <ReadLessons
      api={api}
      language={language}
      toolbar={toolbar}
      top={segments}
      above={page === 'lessons' ? again : undefined}
      page={page === 'watch' ? <ListenWatch media={media} /> : undefined}
      narrator={narrator}
      particle={particle}
      onOpen={onOpen}
    />
  );
}
