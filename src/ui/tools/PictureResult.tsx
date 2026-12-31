import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { besideAtEnd } from '../../reader/picture/fit';
import { layOut } from '../../reader/picture/layout';
import { compare, drawingOf, type ChatPicture } from '../../reader/picture/picture';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { TapSentence } from '../TapSentence';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { LineLook } from './SituationLineResult';
import { PictureView } from './PictureView';

/**
 * How it went for a picture, over how the lines went: how much of the friend's drawing is the same, the two pictures
 * with a ring around what isn't, and how to say each of those (`feedback.said`).
 */
export function PictureResult({ chat, picture, feedback, look, lang }: Pick<LineLook, 'look' | 'lang'> & { chat: Chat; picture: ChatPicture; feedback: SituationFeedback }) {
  const c = useTheme();
  const beside = besideAtEnd(useWindowDimensions().width);
  const { name } = friendRoles(chat.language);
  const { mine, theirs, same, of, off, rings } = useMemo(() => {
    const drawing = drawingOf({ lines: chat.lines });
    const spots = layOut(picture.things);
    const how = compare(picture.things, drawing);
    return { ...how, mine: spots, theirs: layOut(drawing, spots), rings: new Set(how.off.map((o) => o.thing)) };
  }, [chat.lines, picture]);
  // Said in the order they were sent, which is this one.
  const said = feedback.said?.length === off.length ? feedback.said : [];
  const framed = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth } as const;
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  const each = beside ? { flex: 1, gap: space.s } : { gap: space.s };
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{`${same} of ${of} the same`}</Text>
      <View style={{ flexDirection: beside ? 'row' : 'column', gap: space.l }}>
        <View style={each}>
          <Text style={label}>Your picture</Text>
          <PictureView spots={mine} mine rings={rings} label="Your picture" style={framed} />
        </View>
        <View style={each}>
          <Text style={label}>{`${name}'s drawing`}</Text>
          <PictureView spots={theirs} mine={false} rings={rings} label={`${name}'s drawing`} style={framed} />
        </View>
      </View>
      {off.length ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>{"What's in your picture"}</Text>
          {off.map((o, i) => (
            <View key={`${o.what} ${o.thing}`} style={{ gap: space.xs }}>
              {said[i] ? (
                <TapSentence language={chat.language} english={o.said} style={{ ...look, color: c.text }} segments={[{ text: said[i], marked: false }]}>
                  <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{said[i]}</Text>
                </TapSentence>
              ) : null}
              <Text style={{ ...type.subhead, color: said[i] ? c.textSecondary : c.text }}>{o.said}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
