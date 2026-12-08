import { useFocusEffect, useRouter } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { Api, AudioLesson, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { lessonsOffered, type Particle } from '../../reader/lessons';
import { LISTEN_PAGE_LABELS, listenPages, shownListenPage, type ListenPage } from '../../reader/listenPages';
import { prefs, savePrefs } from '../../reader/storage';
import { Help, Screen, Segments } from '../kit';
import { readable, space } from '../theme';
import { ListenWatch, useListenMedia } from './ListenMedia';
import { ReadLessons } from './ReadLessons';
import { ReadListenAgain } from './ReadListenAgain';

/**
 * The Listen tab (the `lessons` route holds the header; docs/read-and-listen/architecture.md, "Read
 * and Listen tabs"): up to three pages under a segmented control (src/reader/listenPages.ts). Videos
 * and Podcasts are there while their switches are on (Settings, Reading and listening), and Lessons
 * (the Hear again card for texts from your reading, then the audio lessons) where the language has
 * audio lessons. The control shows only with two pages or more. The tab opens on the page picked
 * last, read again each time it comes into view so `listenOnLessons` (storage.ts) takes effect.
 */
export function ListenTab({ api, language, toolbar, narrator, particle, onOpen }: {
  api: Api;
  language: Language;
  /** The header's buttons for the page shown, whose gear opens that page's settings. */
  toolbar: (page: ListenPage | null) => React.ReactNode;
  narrator: string;
  particle: Particle;
  onOpen: (lesson: AudioLesson) => void;
}) {
  const router = useRouter();
  const media = useListenMedia(api, language);
  const [last, setLast] = useState<ListenPage>(() => prefs().listenPage);
  useFocusEffect(useCallback(() => setLast(prefs().listenPage), []));
  const offered = lessonsOffered(language);
  const pages = listenPages(media.on, offered);
  const page = shownListenPage(pages, last);
  const pick = (p: ListenPage) => {
    setLast(p);
    savePrefs({ listenPage: p });
  };
  const again = (
    <ReadListenAgain
      api={api}
      onPlay={([first, ...rest]) => router.push({ pathname: '/reader', params: { source: JSON.stringify({ kind: 'past', text: first, listen: rest }) } })}
    />
  );
  const segments = page && pages.length > 1 ? (
    <Segments<ListenPage>
      options={pages.map((p) => ({ value: p, label: LISTEN_PAGE_LABELS[p] }))}
      value={page}
      onChange={pick}
    />
  ) : null;
  const watch = page === 'videos' || page === 'podcasts' ? <ListenWatch api={api} media={media} only={page} /> : undefined;

  if (!offered) {
    return (
      <Screen title="Listen" toolbar={toolbar(page)}>
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.m, paddingBottom: space.l, gap: space.l }}>
          {segments}
          {again}
          {watch ? <View style={{ marginHorizontal: -space.l }}>{watch}</View> : null}
          <Help>{`There are no audio lessons in ${LANGUAGES[language].name}. Choose another language from the flag at the top.`}</Help>
        </ScrollView>
      </Screen>
    );
  }
  return (
    <ReadLessons
      api={api}
      language={language}
      toolbar={toolbar(page)}
      top={segments}
      above={page === 'lessons' ? again : undefined}
      page={watch}
      narrator={narrator}
      particle={particle}
      onOpen={onOpen}
    />
  );
}
