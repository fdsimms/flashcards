import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { askedWords } from '../../reader/picture/asked';
import { barSaid, eveningOf, moodIn, wentAtBar, type Evening, type MixUp, type Went } from '../../reader/picture/meeting';
import { wentAtTable } from '../../reader/picture/orders';
import type { Mood } from '../../reader/picture/people';
import type { Meeting } from '../../reader/picture/strangers';
import { tellAsk } from '../../reader/picture/tellFriend';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { HeardSentence } from './AboutYou';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { BarOrders } from './BarOrders';
import { BarView } from './BarView';
import { Note, Said } from './PictureResultParts';
import { FootButton } from './PracticeCard';
import { RegularResult, SeeAgain } from './RegularResult';
import type { LineLook } from './SituationLineResult';

type Lines = Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'>;

/**
 * How it went at the bar, over how the lines went: the stranger with what was found out of them, telling the language's friend
 * about it, what was ordered, what the stranger understood of the learner, with the two words to hear where one was taken for the
 * other, and the words asked for. With somebody met before, what was remembered of them is under the title.
 */
export function BarResult({ chat, meeting, feedback, onTell, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; meeting: Meeting; feedback: SituationFeedback; /** Calls the friend to tell them; none on a conversation from before. */ onTell?: () => void }) {
  const c = useTheme();
  const { now, mood, went, orders, asked, ask } = useMemo(() => {
    const lines = { lines: chat.lines, done: true }, evening = eveningOf(lines, meeting);
    return { now: evening, mood: moodIn(lines), went: wentAtBar(lines, meeting, feedback), orders: wentAtTable(lines, evening.tab, meeting, evening.known), asked: askedWords({ ...lines, picture: meeting }, feedback), ask: tellAsk(lines, meeting, evening) };
  }, [chat.lines, meeting, feedback]);
  const line: Lines = { language: chat.language, look, lang, voice };
  const tell = ask && onTell ? <TellFriend {...ask} onPress={onTell} /> : null;
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      {meeting.back ? <RegularResult meeting={meeting} now={now} tell={tell} /> : <MetSomeone meeting={meeting} now={now} mood={mood} title={went.title} said={went.said}>{tell}</MetSomeone>}
      <SeeAgain meeting={meeting} />
      <BarOrders notes={orders} instead={went.wrongDish} {...line} />
      <Understood who={meeting.name} went={went} {...line} />
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}

/** Who it was, with what was found out in the bubbles as it is at the bar. What never came up stays empty there, and isn't said. */
export function MetSomeone({ meeting, now, mood, title, said, children }: { meeting: Meeting; now: Evening; mood: Mood; /** Nothing is said under the picture without one. */ title: string; said: string; children?: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.l, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
      <BarView meeting={meeting} now={now} mood={mood} label={barSaid(now, meeting)} style={{ borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth }} />
      {title ? (
        <View style={{ gap: space.xs }}>
          <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{title}</Text>
          {said ? <Text style={{ ...type.body, color: c.text, textAlign: 'center' }}>{said}</Text> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

/** What the stranger understood of the learner, as sentences, and the words where one was taken for another. */
export function Understood({ who, went, ...line }: Lines & { /** The stranger, as a sentence says them. */ who: string; went: Pick<Went, 'heard' | 'mixed'> }) {
  const c = useTheme();
  if (!went.heard.length) return null;
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>{`What ${who} understood about you`}</Text>
      {went.heard.map((h) => <HeardSentence key={h.about} heard={h} />)}
      {went.mixed.map((x, i) => <Mixed key={i} mixUp={x} {...line} />)}
    </View>
  );
}

/**
 * Calling the friend to tell them who was there. Only when it's tapped (the owner's choice, 2 January 2027, over the friend
 * walking in partway, and over them coming over only when they're asked to).
 */
export function TellFriend({ said, label, onPress }: { said: string; label: string; onPress: () => void }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.m, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
      <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{said}</Text>
      <FootButton variant="secondary" icon="phone.fill" label={label} onPress={onPress} />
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
