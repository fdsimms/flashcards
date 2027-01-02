import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { askedWords } from '../../reader/picture/asked';
import type { ChatPicture } from '../../reader/picture/games';
import { eveningOf, moodIn, soFarAtBar, wentAtBar } from '../../reader/picture/meeting';
import { wentAtTable } from '../../reader/picture/orders';
import { namedLines } from '../../reader/picture/selling';
import { called, type Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { hairline, space, useTheme } from '../theme';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { BarOrders } from './BarOrders';
import { MetSomeone, Understood } from './BarResult';
import { DrillResult } from './DrillResult';
import type { LineLook } from './SituationLineResult';
import { PointedAt } from './StallResult';
import { TutorResult } from './TutorResult';

type Lines = Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'>;

/**
 * How it's going in a conversation with a picture that goes on after this (src/reader/carryOn.ts), over how the lines went.
 * Nothing that's still to be found out, noticed or remembered is in it: How it went has that, once it's over (PictureEnd.tsx).
 */
export function PictureSoFar({ chat, picture, feedback, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; picture: ChatPicture; feedback: SituationFeedback }) {
  const c = useTheme();
  const asked = useMemo(() => askedWords({ lines: chat.lines, picture }, feedback), [chat.lines, picture, feedback]);
  const named = useMemo(() => (picture.game === 'shop' ? namedLines({ lines: chat.lines }, picture, feedback) : []), [chat.lines, picture, feedback]);
  const line: Lines = { language: chat.language, look, lang, voice };
  if (picture.game === 'lesson') return <TutorResult chat={chat} tutoring={picture} />;
  if (picture.game === 'drill') return <DrillResult chat={chat} drill={picture} />;
  if (picture.game !== 'meet' && !asked.length && !named.length) return null;
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      {picture.game === 'meet' ? <AtBar lines={chat.lines} meeting={picture} feedback={feedback} {...line} /> : null}
      <PointedAt named={named} {...line} />
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}

/** The evening so far: how much has been found out of somebody new, what was ordered and what they've understood. */
function AtBar({ lines, meeting, feedback, ...line }: Lines & { lines: Chat['lines']; meeting: Meeting; feedback: SituationFeedback }) {
  const { now, mood, met, went, orders } = useMemo(() => {
    const said = { lines }, evening = eveningOf(said, meeting);
    return {
      now: evening, mood: moodIn(said), met: soFarAtBar(evening, meeting), went: wentAtBar(said, meeting, feedback),
      // A wrong dish not noticed yet is the learner's to notice.
      orders: wentAtTable(said, evening.tab, meeting, evening.known).filter((n) => !n.couldSay),
    };
  }, [lines, meeting, feedback]);
  return (
    <>
      <MetSomeone meeting={meeting} now={now} mood={mood} {...met} />
      <BarOrders notes={orders} instead="" {...line} />
      <Understood who={called(meeting, now.known).they} went={went} {...line} />
    </>
  );
}
