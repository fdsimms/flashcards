import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { ScrollView } from 'react-native';
import type { Api, AudioLesson, Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { lessonsOffered } from '../../reader/lessons';
import { LISTEN_PAGE_LABELS, listenPages, shownListenPage, type ListenPage } from '../../reader/listenPages';
import { prefs, savePrefs } from '../../reader/storage';
import { Help, Screen, Segments } from '../kit';
import { SheetBody, TableSheet } from '../TableSheet';
import { readable, space } from '../theme';
import { ListenWatch, useListenMedia } from './ListenMedia';
import { ReadLessons } from './ReadLessons';
import { PlayerRoom } from './tabPlayerStore';
import { usePullToSearch } from '../spotlight/usePullToSearch';

/**
 * The Listen tab (the `lessons` route holds the header; docs/read-and-listen/architecture.md, "Read
 * and Listen tabs"): up to three pages under a segmented control (src/reader/listenPages.ts). Videos
 * and Podcasts are there while their switches are on (Settings, Reading and listening, Texts, videos and podcasts), and Lessons
 * (the audio lessons) where the language has audio lessons. The control shows only with two pages or more. The tab opens on the page picked
 * last, read again each time it comes into view so `listenOnLessons` (storage.ts) takes effect.
 */
export function ListenTab({ api, language, toolbar, onOpen }: {
  api: Api;
  language: Language;
  /** The header's buttons for the page shown, whose gear opens that page's settings. */
  toolbar: (page: ListenPage | null) => React.ReactNode;
  onOpen: (lesson: AudioLesson) => void;
}) {
  const media = useListenMedia(api, language);
  const pullToSearch = usePullToSearch();
  const [last, setLast] = useState<ListenPage>(() => prefs().listenPage);
  useFocusEffect(useCallback(() => setLast(prefs().listenPage), []));
  const offered = lessonsOffered(language);
  const pages = listenPages(media.on, offered);
  const page = shownListenPage(pages, last);
  const pick = (p: ListenPage) => {
    setLast(p);
    savePrefs({ listenPage: p });
  };
  const segments = page && pages.length > 1 ? (
    <Segments<ListenPage>
      options={pages.map((p) => ({ value: p, label: LISTEN_PAGE_LABELS[p] }))}
      value={page}
      onChange={pick}
      style={{ paddingHorizontal: space.l, paddingBottom: space.m }}
    />
  ) : null;
  const noLessons = offered ? null : <Help>{`There are no audio lessons in ${LANGUAGES[language].name}. Choose another language from the flag at the top.`}</Help>;
  const watch = page === 'videos' || page === 'podcasts' ? <ListenWatch media={media} only={page} note={noLessons} /> : undefined;

  if (!offered) {
    return (
      <Screen title="Listen" toolbar={toolbar(page)}>
        <ScrollView refreshControl={pullToSearch} contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingTop: space.s }}>
          {segments}
          {watch ?? <TableSheet><SheetBody>{noLessons}</SheetBody></TableSheet>}
          <PlayerRoom />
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
      page={watch}
      onOpen={onOpen}
    />
  );
}
