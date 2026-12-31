import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { askedWords } from '../../reader/picture/asked';
import { layOut } from '../../reader/picture/layout';
import { couldSay, howMoved, roomNow, type MovingDay } from '../../reader/picture/moving';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { Said, Score } from './PictureResultParts';
import { PictureView } from './PictureView';
import type { LineLook } from './SituationLineResult';

/** How it went for Moving day, over how the lines went: the place words used, the room, and what could have been said with the ones that weren't. */
export function MovingResult({ chat, day, feedback, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; day: MovingDay; feedback: SituationFeedback }) {
  const c = useTheme();
  const { used, of, right, lines, spots, unused, asked } = useMemo(() => {
    const said = { lines: chat.lines };
    return { ...howMoved(said, feedback), spots: layOut(roomNow(said, day), layOut(day.things)), unused: couldSay(said, day), asked: askedWords({ ...said, picture: day }, feedback) };
  }, [chat.lines, day, feedback]);
  // In the order they were sent, which is this one.
  const how = feedback.said?.length === unused.length ? feedback.said : [];
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Score n={used} of={of} what="place words used" />
        {lines ? <Score n={right} of={lines} what="lines right" /> : null}
      </View>
      <View style={{ gap: space.s, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <Text style={label}>Your room</Text>
        <PictureView spots={spots} mine label="Your room" style={{ borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth }} />
      </View>
      {unused.length ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>{unused.length === 1 ? "The place word you didn't use" : "Place words you didn't use"}</Text>
          {unused.map((u, i) => (how[i]
            ? <Said key={u.word} line={how[i]} english={u.said} language={chat.language} look={look} lang={lang} voice={voice} />
            : <Text key={u.word} style={{ ...type.subhead, color: c.text }}>{u.said}</Text>
          ))}
        </View>
      ) : null}
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}
