import React from 'react';
import { View } from 'react-native';
import { ghostWords, nothing } from '../../core/ghost';
import type { Api, GlossLanguage, Shelf } from '../../reader/api';
import { Ghost } from '../Ghost';
import { TableSheet } from '../TableSheet';
import { space } from '../theme';
import { Cover, CoverRow } from './Cover';
import { ReadStoryTop } from './ReadStoryTop';
import { sampleStory } from './sampleStory';

/** A shelf with only a series on it, its next episode written. */
const sampleShelf = (language: GlossLanguage): Shelf => ({
  language,
  languages: [],
  texts: [],
  writing: [],
  story: sampleStory(language),
});

/** The Read tab while its shelf loads: a series' next episode on the table, and the rows of books on the sheet. */
export function ReadShelfSkeleton({ api, language = 'en' }: { api: Api; language?: GlossLanguage }) {
  const books = [false, true, false].map((tall, i) => (
    <Cover key={i} color="transparent" tall={tall} kind="Dialogue" title={ghostWords(10, language)} subtitle={ghostWords(16)} meta="" length="3 min" onPress={nothing} />
  ));
  return (
    <Ghost>
      <ReadStoryTop api={api} shelf={sampleShelf(language)} saved={null} onPlayWord={nothing} onOpen={nothing} onStory={nothing} onNew={nothing} offline={false} />
      <TableSheet>
        <View style={{ gap: space.xl }}>
          <CoverRow title="Texts" action={{ label: 'Play all (13 min)', unread: true, onPress: nothing }}>{books}</CoverRow>
          <CoverRow title="Reread" action={{ label: 'See all', onPress: nothing }}>{books}</CoverRow>
        </View>
      </TableSheet>
    </Ghost>
  );
}
