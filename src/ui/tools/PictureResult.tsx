import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { besideAtEnd } from '../../reader/picture/fit';
import { askedWords } from '../../reader/picture/asked';
import { layOut } from '../../reader/picture/layout';
import { drawingOf, factsOf, howItWent, parted, rightThisTime, underIn, worthAnother, type ToldPicture } from '../../reader/picture/picture';
import type { Chat } from '../../reader/situations';
import { Icon, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import type { AddingWords } from './AddWord';
import { AskedWords } from './AskedWords';
import { FootButton } from './PracticeCard';
import type { LineLook } from './SituationLineResult';
import { Said, Score } from './PictureResultParts';
import { PictureView } from './PictureView';

/** Under How it went for a picture: the same one again first, while there's something to put right. */
export function PictureButtons({ chat, picture, feedback, onSame, onNew, onDone }: { chat: Chat; picture: ToldPicture; feedback: SituationFeedback; onSame: () => void; onNew: () => void; onDone: () => void }) {
  const again = worthAnother(howItWent(chat, picture, feedback));
  return (
    <View style={{ gap: space.s }}>
      {again ? <FootButton label="Try this picture again" onPress={onSame} /> : null}
      <View style={{ flexDirection: 'row', gap: space.s }}>
        <FootButton variant="secondary" label="New picture" style={{ flex: 1 }} onPress={onNew} />
        <FootButton variant={again ? 'secondary' : undefined} label="Done" style={{ flex: 1 }} onPress={onDone} />
      </View>
    </View>
  );
}

/**
 * How it went for a picture, over how the lines went: how much of the friend's drawing is the same beside how many of the
 * learner's lines were right, since a few words alone can get a drawing right; the two pictures
 * with a ring around what isn't; what a second try put right; how to say each thing still wrong (`feedback.said`); and what
 * they asked the name of.
 */
export function PictureResult({ chat, picture, feedback, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; picture: ToldPicture; feedback: SituationFeedback }) {
  const c = useTheme();
  const beside = besideAtEnd(useWindowDimensions().width);
  const { name } = friendRoles(chat.language);
  const { mine, theirs, same, of, off, rings, right, lines, fixed } = useMemo(() => {
    const { inside } = parted(drawingOf({ lines: chat.lines }, picture));
    const spots = layOut(picture.things);
    const how = howItWent({ lines: chat.lines }, picture, feedback);
    return { ...how, mine: spots, theirs: layOut(inside, spots), rings: new Set(how.off.map((o) => o.thing)), fixed: rightThisTime(picture, how.off) };
  }, [chat.lines, picture, feedback]);
  const asked = useMemo(() => askedWords({ lines: chat.lines, picture }, feedback), [chat.lines, picture, feedback]);
  // Said in the order they were sent, which is this one.
  const said = feedback.said?.length === off.length ? feedback.said : [];
  const framed = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth } as const;
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  const each = beside ? { flex: 1, gap: space.s } : { gap: space.s };
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <View style={{ flexDirection: 'row', gap: space.m }}>
        <Score n={same} of={of} what="things drawn right" before={picture.last && `${picture.last.same} of ${picture.last.of}`} />
        {lines ? <Score n={right} of={lines} what="lines right" before={picture.last && `${picture.last.right} of ${picture.last.lines}`} /> : null}
      </View>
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
      {fixed.length ? (
        <View style={{ gap: space.s }}>
          <Text style={label}>Right this time</Text>
          {fixed.map((p) => (
            <View key={p.thing} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              <Icon name="checkmark" size={14} color={c.good} />
              <Text style={{ ...type.body, color: c.text, flex: 1 }}>{factsOf(p, underIn(picture.things)).join(' ')}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {off.length ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>{"What's in your picture"}</Text>
          {off.map((o, i) => (said[i]
            ? <Said key={`${o.what} ${o.thing}`} line={said[i]} english={o.said} language={chat.language} look={look} lang={lang} voice={voice} />
            : <Text key={`${o.what} ${o.thing}`} style={{ ...type.subhead, color: c.text }}>{o.said}</Text>
          ))}
          {off.some((o) => o.what !== 'extra') ? <Text style={{ ...type.footnote, color: c.textSecondary }}>What you missed comes up more in your next pictures.</Text> : null}
        </View>
      ) : null}
      <AskedWords words={asked} look={look} lang={lang} voice={voice} {...adding} />
    </View>
  );
}
