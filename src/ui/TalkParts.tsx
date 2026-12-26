import React from 'react';
import { View, type TextStyle } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import type { Language } from '../reader/api';
import { Text } from './kit';
import { FootButton } from './tools/PracticeCard';
import { PlayDot } from './PlayCircle';
import { useQuietPlay } from './quietPlay';
import { QuietDot } from './QuietDot';
import { TapSentence } from './TapSentence';
import type { SkillTalk } from './useSkillTalk';
import type { TalksOnCard } from './useUnitTalks';
import { WorkingLine } from './WorkingMark';
import { space, type, useTheme } from './theme';

/** What a Listening and a Replying card's faces share (SkillListening.tsx, SkillReplying.tsx). */

/** A line of the language on its card once it's shown. With its `english`, its words can be tapped: one written for the card, not one just said, whose words would be looked up anew each time. */
export function SaidLine({ text, english, language, style, center }: { text: string; english?: string; language: Language; style?: TextStyle; center?: boolean }) {
  const c = useTheme();
  const look = { ...type.reading, color: c.text, ...(center ? { textAlign: 'center' as const } : null), ...style };
  const plain = <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={look}>{text}</Text>;
  return english ? <TapSentence language={language} segments={[{ text, marked: false }]} english={english} style={look} center={center}>{plain}</TapSentence> : plain;
}

/** A small play button of the card's; in Quiet mode, the crossed-out speaker (quietPlay.tsx). */
export function TalkPlay({ talk, sound, label }: { talk: SkillTalk; sound: Parameters<SkillTalk['button']>[0]; label: string }) {
  const quiet = useQuietPlay();
  if (quiet) return <QuietDot onPress={quiet} />;
  if (!talk.audible) return null;
  return <PlayDot label={label} {...talk.button(sound)} />;
}

/** The card's face while it has nothing to ask on this phone: that it's being asked for, or why there's nothing yet. */
export function TalkMissing({ talks }: { talks: TalksOnCard | undefined }) {
  const c = useTheme();
  if (!talks?.problem) return <WorkingLine text="Getting this card from your server" />;
  return <Text style={{ ...type.reading, color: c.textBody, textAlign: 'center' }}>{talks.problem}</Text>;
}

export function TalkMissingFooter({ onBury }: { onBury: () => void }) {
  return <View style={{ gap: space.s }}><FootButton label="Bury until tomorrow" onPress={onBury} /></View>;
}
