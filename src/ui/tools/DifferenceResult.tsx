import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { askedWords } from '../../reader/picture/asked';
import { differencesIn, howSpotted, notFound, type Differences } from '../../reader/picture/differing';
import { besideAtEnd } from '../../reader/picture/fit';
import { layOut } from '../../reader/picture/layout';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { Said, Score } from './PictureResultParts';
import { PictureView } from './PictureView';
import type { LineLook } from './SituationLineResult';

/** How it went for Spot the difference, over how the lines went: what was found, the two pictures with a ring around all that's different, and what wasn't found as the friend would say it. */
export function DifferenceResult({ chat, pictures, feedback, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; pictures: Differences; feedback: SituationFeedback }) {
  const c = useTheme();
  const beside = besideAtEnd(useWindowDimensions().width);
  const { name } = friendRoles(chat.language);
  const { found, of, right, lines, mine, theirs, rings, missed, asked } = useMemo(() => {
    const said = { lines: chat.lines }, spots = layOut(pictures.things);
    return {
      ...howSpotted(said, pictures, feedback), mine: spots, theirs: layOut(pictures.theirs, spots), rings: new Set(differencesIn(pictures).map((d) => d.thing)),
      missed: notFound(said, pictures), asked: askedWords({ ...said, picture: pictures }, feedback),
    };
  }, [chat.lines, pictures, feedback]);
  // In the order they were sent, which is this one.
  const how = feedback.said?.length === missed.length ? feedback.said : [];
  const framed = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth } as const;
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  const each = beside ? { flex: 1, gap: space.s } : { gap: space.s };
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Score n={found} of={of} what="found" />
        {lines ? <Score n={right} of={lines} what="lines right" /> : null}
      </View>
      <View style={{ flexDirection: beside ? 'row' : 'column', gap: space.l }}>
        <View style={each}>
          <Text style={label}>Your picture</Text>
          <PictureView spots={mine} mine rings={rings} label="Your picture" style={framed} />
        </View>
        <View style={each}>
          <Text style={label}>{`${name}'s picture`}</Text>
          <PictureView spots={theirs} mine rings={rings} label={`${name}'s picture`} style={framed} />
        </View>
      </View>
      {missed.length ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>{missed.length === 1 ? "You didn't find this one" : "You didn't find these"}</Text>
          {missed.map(({ thing, said }, i) => {
            const english = `In ${name}'s picture, ${said[0]!.toLowerCase()}${said.slice(1)}`;
            return how[i]
              ? <Said key={thing} line={how[i]} english={english} language={chat.language} look={look} lang={lang} voice={voice} />
              : <Text key={thing} style={{ ...type.subhead, color: c.text }}>{english}</Text>;
          })}
        </View>
      ) : null}
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}
