import React, { useState } from 'react';
import { View } from 'react-native';
import { askAbout, askHowToSay, EXAMPLE_WORD } from '../../reader/askWord';
import type { Language, SituationTurn } from '../../reader/api';
import { inPicture } from '../../reader/picture/games';
import { isStallPoint } from '../../reader/picture/selling';
import { isThing, isWorn, type ThingId, type WornId } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { Button, CloseButton, Text, TextButton } from '../kit';
import { PlayDot } from '../PlayCircle';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { useParticle } from '../useParticle';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import { BarPointed, type HearLine } from './BarPointed';
import { ThingPicture } from './PictureView';
import type { TextLook } from './SituationLineResult';
import { StallPointed } from './StallPointed';
import { TheirWords } from './TheirWords';
import type { Pointing } from './usePointing';

export interface Asking {
  look: TextLook;
  lang: string;
  /** How tall the keyboard is, 0 while it's away: with it up there's little room. */
  keyboard: number;
  /** Says a question aloud. */
  onPlay: (question: string) => ReturnType<PlaySound>;
}

export type QuestionProps = Asking & {
  question: string;
  english?: string;
  /** One of several. */
  small?: boolean;
  /** One with a gap in it, which isn't played. */
  unsaid?: boolean;
  /** What its button is, for a line that isn't the learner's to say. */
  playLabel?: string;
  /** The line of theirs it is, whose words can be tapped. */
  said?: { turn: SituationTurn; language: Language };
};

/** A question to say, or a line of theirs, read and heard, with its `english` under it. */
export function Question({ question, english, small, unsaid, playLabel, said, look, lang, keyboard, onPlay }: QuestionProps) {
  const c = useTheme();
  const { playing, loading, tap } = useSoundingButton();
  const least = Math.min(type.callout.fontSize, look.fontSize);
  const size = keyboard ? least : small ? Math.max(least, look.fontSize * 0.8) : look.fontSize;
  const sized = { ...look, fontSize: size, lineHeight: size * (look.lineHeight / look.fontSize) };
  return (
    <View style={{ flex: 1, flexDirection: 'row', alignItems: said ? 'flex-start' : 'center', gap: space.s }}>
      <View style={{ flex: 1 }}>
        {said ? <TheirWords {...said} look={sized} lang={lang} /> : <Text accessibilityLanguage={lang} style={{ ...sized, color: c.text }}>{question}</Text>}
        {english ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{english}</Text> : null}
      </View>
      {unsaid ? null : <PlayDot label={playLabel ?? (english ? `Play how to say: ${english}` : 'Play the question')} playing={playing} loading={loading} onPress={() => tap(() => onPlay(question))} />}
    </View>
  );
}

/**
 * Over the microphone while a thing in the picture is picked: the thing, and what to do with it (at a stall, StallPointed.tsx; at the bar, BarPointed.tsx). The question is the
 * learner's to say, so it waits behind How do I ask? `differs`: says it's different in the friend's picture
 * (useSpotting.ts), which is `name`'s.
 */
export function PointedRow({ chat, pointing, name, differs, onHear, ...asking }: Asking & { chat: Chat; pointing: Pointing; name: string; differs?: () => void; onHear: HearLine }) {
  const { thing } = pointing, { picture } = chat;
  if (picture?.game === 'meet') return <BarPointed chat={chat} meeting={picture} pointing={pointing} onHear={onHear} {...asking} />;
  if (picture?.game === 'shop') return isStallPoint(thing) ? <StallPointed key={thing} chat={chat} shop={picture} point={thing} onClose={pointing.clear} {...asking} /> : null;
  if (!isThing(thing) && !isWorn(thing)) return null;
  return (
    <>
      <Pointed key={thing} chat={chat} thing={thing} onClose={pointing.clear} {...asking} />
      {differs ? <Button variant="secondary" label={`It's different in ${name}'s picture`} onPress={differs} /> : null}
    </>
  );
}

function Pointed({ chat, thing, onClose, ...asking }: Asking & { chat: Chat; thing: ThingId | WornId; onClose: () => void }) {
  const c = useTheme();
  const { ask, question } = askAbout(chat.language, thing, useParticle());
  const [shown, setShown] = useState(false);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, backgroundColor: c.surface, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, borderRadius: radius.l, ...smooth, paddingVertical: space.xs, paddingLeft: space.s }}>
      <ThingPicture thing={inPicture(chat, thing)} />
      {shown ? <Question question={question} {...asking} /> : (
        // The button goes under the words where there's no room beside them.
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s }}>
          <Text accessibilityLiveRegion="polite" style={{ ...type.callout, fontWeight: '600', color: c.text, flexGrow: 1, flexShrink: 1 }}>{ask}</Text>
          <TextButton small label="How do I ask?" onPress={() => setShown(true)} />
        </View>
      )}
      <CloseButton label="Don't ask" onPress={onClose} />
    </View>
  );
}

/**
 * Under the box or the microphone in a conversation with no picture: how to ask for a word, with an English one to change.
 * With the keyboard up there's room only for the question, there to type from if it was opened.
 */
export function AskHow({ language, pointing: { how, setHow }, ...asking }: Asking & { language: Language; pointing: Pointing }) {
  const c = useTheme();
  const question = askHowToSay(language, EXAMPLE_WORD, useParticle());
  if (!question || (asking.keyboard && !how)) return null;
  return (
    <View style={{ gap: space.xs }}>
      {asking.keyboard ? null : <TextButton small label="How do I ask for a word?" chevron={how ? 'up' : 'down'} accessibilityState={{ expanded: how }} onPress={() => setHow(!how)} style={{ alignSelf: 'flex-start' }} />}
      {how ? <View style={{ flexDirection: 'row' }}><Question question={question} {...asking} /></View> : null}
      {how && !asking.keyboard ? <Text style={{ ...type.caption, color: c.textSecondary }}>{`Say the word you need in place of “${EXAMPLE_WORD}”.`}</Text> : null}
    </View>
  );
}
