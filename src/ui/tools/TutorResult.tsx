import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { linesToCheck, type Chat } from '../../reader/situations';
import { COUNTS } from '../../reader/picture/counted';
import { gameAbout, gameTitle } from '../../reader/picture/games';
import { LESSON_TITLE, nextTime, TUTOR, wordsWent, type Tutoring } from '../../reader/picture/lesson';
import { tellLesson } from '../../reader/picture/tellFriend';
import { Group, Help, NavRow, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { TellFriend } from './BarResult';

/** How a lesson went, over how its other lines did: each word, whether it came by itself, and once it's `over` what to do with it next. */
export function TutorResult({ chat, tutoring, over, onTell }: { chat: Chat; tutoring: Tutoring; over?: boolean; /** Calls the friend to tell them about it. */ onTell?: () => void }) {
  const c = useTheme();
  const { words, next } = useMemo(() => ({ words: wordsWent(chat, tutoring).filter((w) => w.how), next: nextTime(chat, tutoring) }), [chat, tutoring]);
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: c.surface, borderRadius: radius.l, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, padding: space.l, gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.title, color: c.text }}>{LESSON_TITLE}</Text>
        {words.length ? words.map(({ word, how }, i) => (
          <View key={word} accessible style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, borderTopWidth: i ? hairline : 0, borderTopColor: c.border, paddingTop: i ? space.s : 0 }}>
            <Text accessibilityLanguage="th-TH" style={{ ...type.title, fontWeight: '600', color: c.text, minWidth: 48 }}>{word}</Text>
            <View style={{ flex: 1 }}>
              <Text style={{ ...type.body, color: c.text }}>{COUNTS[word].on}</Text>
              <Text style={{ ...type.footnote, fontWeight: '600', color: how === 'own' ? c.goodInk : c.warningInk }}>{how === 'own' ? 'On your own' : 'With help'}</Text>
            </View>
          </View>
        )) : <Help>{`You finished before ${TUTOR.name} asked about any of the words.`}</Help>}
      </View>
      {over ? (
        <View style={{ gap: space.s }}>
          <Text style={label}>Homework</Text>
          <Group><NavRow first label={gameTitle('fruit', 'th')} detail={gameAbout('fruit', 'th')} onPress={() => router.push({ pathname: '/tool', params: { id: 'situations', language: 'th', game: 'fruit' } })} /></Group>
        </View>
      ) : null}
      {over && next ? (
        <View style={{ gap: space.xs }}>
          <Text style={label}>Next time</Text>
          <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{next}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{`${TUTOR.name} will ask again without help.`}</Text>
        </View>
      ) : null}
      {onTell && words.length ? <TellFriend {...tellLesson(chat.language)} onPress={onTell} /> : null}
      <AllHelped chat={chat} />
    </View>
  );
}

/** In place of how each line went, once the tutor went through all of them as they were said. */
export function AllHelped({ chat }: { chat: Chat }) {
  return linesToCheck(chat).size ? null : <Help>{`${TUTOR.name} helped with every line you said, so there's nothing more to fix.`}</Help>;
}
