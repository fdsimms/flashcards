import React from 'react';
import { Modal, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Language, Word } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import type { HereIs } from '../../tools/grammarBook/smallWords';
import { Group, Section, SheetHeader, Text } from '../kit';
import { PlayPill } from '../PlayButton';
import { radius, smooth, space, type, useTheme } from '../theme';
import { MarkedText, PageRow } from './BookRow';
import { usePagesOpen } from './usePagesOpen';

/**
 * What a small word tapped in a sentence does there, opened from its chip on the word's popup: ได้ is "can" after its
 * verb. iOS's own page sheet, as the form sheet is (ReadFormSheet). Where the sentence doesn't settle it, everything the
 * word does is listed instead (`hereIs`). `onClose` ends the lookup.
 */
export function WhatItDoes({ language, word, here, onPlay, onClose }: { language: Language; word: Word; here: HereIs; onPlay: () => void; onClose: () => void }) {
  const c = useTheme();
  const insets = useSafeAreaInsets();
  const pagesOpen = usePagesOpen();
  const speech = LANGUAGES[language].speech;
  return (
    <Modal visible animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} backdropColor={c.surface}>
      <ScrollView
        style={{ flex: 1, backgroundColor: c.surface }}
        contentContainerStyle={{ paddingHorizontal: space.l, paddingTop: space.l, paddingBottom: Math.max(insets.bottom, space.l), gap: space.l }}
      >
        <SheetHeader onClose={onClose}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <Text accessibilityRole="header" accessibilityLanguage={speech} style={{ ...type.sheetTitle, color: c.text }}>{word.text}</Text>
            <PlayPill label={`Play "${word.text}"`} onPlay={onPlay} />
          </View>
          <Text style={{ ...type.body, color: c.textSecondary }}>{here.small.means}</Text>
        </SheetHeader>
        <View style={{ gap: space.s, backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.l }}>
          <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>What is it doing here?</Text>
          {here.says ? <MarkedText language={language} text={here.says} /> : (
            <>
              <Text style={{ ...type.body, color: c.text }}>{"It's one of these:"}</Text>
              {here.small.uses.map((u) => (
                <View key={u.key} style={{ gap: 2, paddingTop: space.xs }}>
                  <Text style={{ ...type.body, color: c.text }}>{`${u.where}: ${u.means}`}</Text>
                  <Text accessibilityLanguage={speech} style={{ ...type.body, color: c.accentInk }}>{u.text}</Text>
                  <Text style={{ ...type.subhead, color: c.textSecondary }}>{u.english}</Text>
                </View>
              ))}
            </>
          )}
        </View>
        {pagesOpen && here.pages.length ? (
          <Section title="In the grammar book">
            <Group>{here.pages.map((p, i) => <PageRow key={p.id} first={i === 0} id={p.id} name={p.name} note={p.note} onOpen={onClose} />)}</Group>
          </Section>
        ) : null}
      </ScrollView>
    </Modal>
  );
}
