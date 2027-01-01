import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { askedWords } from '../../reader/picture/asked';
import { barSaid, eveningOf, friendOf, moodsIn, wentAtBar, type Evening, type MixUp, type ToldLine, type Went } from '../../reader/picture/meeting';
import { wentAtTable } from '../../reader/picture/orders';
import type { Meeting } from '../../reader/picture/strangers';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { BarOrders } from './BarOrders';
import { BarView } from './BarView';
import { FactTile, HeardTile } from './HeardTile';
import { Note, Said } from './PictureResultParts';
import { RegularResult, SeeAgain } from './RegularResult';
import type { LineLook } from './SituationLineResult';

type Lines = Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'>;

/**
 * How it went at the bar, over how the lines went: the two of them, what the friend was told of the stranger, each in the
 * learner's own line, what was ordered, what the stranger understood of the learner, with the two words to hear where one was
 * taken for the other, and the words asked for. With somebody met before, what was remembered of them takes the place of the first two.
 */
export function BarResult({ chat, meeting, feedback, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; meeting: Meeting; feedback: SituationFeedback }) {
  const c = useTheme();
  const { now, moods, went, orders, asked } = useMemo(() => {
    const lines = { lines: chat.lines, done: true }, evening = eveningOf(lines, meeting);
    return { now: evening, moods: moodsIn(lines), went: wentAtBar(lines, meeting, feedback), orders: wentAtTable(lines, evening.tab, meeting), asked: askedWords({ ...lines, picture: meeting }, feedback) };
  }, [chat.lines, meeting, feedback]);
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  const line: Lines = { language: chat.language, look, lang, voice };
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      {meeting.back ? <RegularResult meeting={meeting} now={now} feedback={feedback} {...line} /> : <FirstResult meeting={meeting} now={now} moods={moods} went={went} {...line} />}
      <SeeAgain meeting={meeting} />
      <BarOrders notes={orders} instead={went.wrongDish} {...line} />
      {went.heard.length ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>{`What ${meeting.name} understood about you`}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>{went.heard.map((h) => <HeardTile key={h.about} heard={h} />)}</View>
          {went.mixed.map((x, i) => <Mixed key={i} mixUp={x} {...line} />)}
        </View>
      ) : null}
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}

/** The first time: the two of them, and what the friend was told. */
function FirstResult({ meeting, now, moods, went, ...line }: Lines & { meeting: Meeting; now: Evening; moods: ReturnType<typeof moodsIn>; went: Went }) {
  const c = useTheme();
  return (
    <>
      <View style={{ gap: space.m, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <BarView meeting={meeting} now={now} moods={moods} bubbles={!now.here} label={barSaid(now, meeting)} style={{ borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth }} />
        <View style={{ gap: space.xs }}>
          <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{went.title}</Text>
          {went.said.map((text) => <Text key={text} style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{text}</Text>)}
        </View>
      </View>
      {went.told.length ? (
        <View style={{ gap: space.m }}>
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>{`What you told ${friendOf(meeting)}`}</Text>
          {went.told.map((t, i) => <Told key={t.fact} first={!i} meeting={meeting} told={t} {...line} />)}
        </View>
      ) : null}
    </>
  );
}

function Told({ meeting, told: { fact, line: said, english, notes }, first, ...line }: Lines & { meeting: Meeting; told: ToldLine; first: boolean }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border, paddingTop: first ? 0 : space.m }}>
      <FactTile meeting={meeting} fact={fact} />
      <View style={{ flex: 1, gap: space.s }}>
        {said ? <Said line={said} english={english} {...line} /> : <Text style={{ ...type.body, color: c.text }}>{english}</Text>}
        {notes.map((n) => <Note key={n} text={n} />)}
      </View>
    </View>
  );
}

/** What one word was taken for, and the two of them to hear one after the other. */
function Mixed({ mixUp: { words, said }, ...line }: Lines & { mixUp: MixUp }) {
  return (
    <View style={{ gap: space.s }}>
      <Note text={said} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.m }}>
        {words.map((w) => <View key={w.word} style={{ flexGrow: 1, flexBasis: 130 }}><Said line={w.word} english={w.english} {...line} /></View>)}
      </View>
    </View>
  );
}
