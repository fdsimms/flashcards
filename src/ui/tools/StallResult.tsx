import React, { useMemo } from 'react';
import { View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { askedWords } from '../../reader/picture/asked';
import { moodIn, namedLines, saleNow, stallSaid, wentAtStall, type NamedLine, type Selling } from '../../reader/picture/selling';
import { standing } from '../../reader/picture/stallParts';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { Said } from './PictureResultParts';
import { ThingPicture } from './PictureView';
import type { LineLook } from './SituationLineResult';
import { StallView } from './StallView';

/**
 * How it went at a stall, over how the lines went: the stall as it was left, whether what was handed over was what they asked
 * for or what they bought, and each line said pointing beside the same one with the thing's name in it, which pointing
 * did without.
 */
export function StallResult({ chat, shop, feedback, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; shop: Selling; feedback: SituationFeedback }) {
  const c = useTheme();
  const { sale, stood, mood, went, named, asked } = useMemo(() => {
    const said = { lines: chat.lines }, now = saleNow(said, shop);
    return { sale: now, stood: standing(shop.stall, now.counter), mood: moodIn(said), went: wentAtStall(now, shop), named: namedLines(said, shop, feedback), asked: askedWords({ ...said, picture: shop }, feedback) };
  }, [chat.lines, shop, feedback]);
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  const instead = went.couldSay && feedback.said?.[0];
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <View style={{ gap: space.m, width: '100%', maxWidth: 480, alignSelf: 'center' }}>
        <StallView stall={shop.stall} stood={stood} mood={mood} label={stallSaid(shop.stall, sale)} style={{ borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth }} />
        <View style={{ gap: space.xs }}>
          <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{went.title}</Text>
          {went.said.map((line) => <Text key={line} style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{line}</Text>)}
        </View>
      </View>
      {went.couldSay ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>You could say</Text>
          {instead ? <Said line={instead} english={went.couldSay} language={chat.language} look={look} lang={lang} voice={voice} /> : <Text style={{ ...type.subhead, color: c.text }}>{went.couldSay}</Text>}
        </View>
      ) : null}
      <PointedAt named={named} language={chat.language} look={look} lang={lang} voice={voice} />
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}

/** Each line said pointing, with the thing's name in it. */
export function PointedAt({ named, ...line }: Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'> & { named: readonly NamedLine[] }) {
  const c = useTheme();
  if (!named.length) return null;
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>What you pointed at</Text>
      {named.map((n, i) => <Named key={i} first={!i} line={n} {...line} />)}
    </View>
  );
}

function Named({ line: { seen, said, named, english }, first, ...line }: Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'> & { line: NamedLine; first: boolean }) {
  const c = useTheme();
  const small = { ...type.footnote, color: c.textSecondary } as const;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border, paddingTop: first ? 0 : space.m }}>
      <ThingPicture thing={seen} />
      <View style={{ flex: 1, gap: space.xs }}>
        <Text style={small}>You pointed and said</Text>
        <Text accessibilityLanguage={line.lang} style={{ ...line.look, color: c.text }}>{said}</Text>
        <Text style={{ ...small, marginTop: space.xs }}>Instead of “this”, you could say</Text>
        <Said line={named} english={english} plain {...line} />
      </View>
    </View>
  );
}
