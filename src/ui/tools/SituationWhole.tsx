import React, { useState } from 'react';
import { View } from 'react-native';
import type { SituationFeedback, SituationTurn } from '../../reader/api';
import { inPicture } from '../../reader/picture/games';
import type { Chat } from '../../reader/situations';
import { Text, TextButton } from '../kit';
import { PlayDot } from '../PlayCircle';
import { TapSentence } from '../TapSentence';
import { space, type, useTheme } from '../theme';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import { myBubble, theirBubble } from './bubble';
import { ThingPicture } from './PictureView';
import { SaidLine, SituationLineResult, type LineLook } from './SituationLineResult';

/**
 * How it went's Whole conversation: every line in order, theirs with its play button, words to tap and English
 * behind a tap, and the owner's with its correction. Each of the owner's lines can be tried again: the
 * conversation goes back to just before it and carries on with new answers (`tryAgain`, src/reader/situations.ts).
 */
export function SituationWhole({ chat, feedback, onPlay, onTryAgain, ...line }: LineLook & {
  chat: Chat;
  feedback: SituationFeedback;
  /** Plays one of their lines. */
  onPlay: (turn: SituationTurn) => ReturnType<PlaySound>;
  /** Goes back to just before the owner's line at this index. */
  onTryAgain: (index: number) => void;
}) {
  const c = useTheme();
  const name = chat.roles?.name ?? 'Them';
  const judged = new Map(feedback.lines.map((l) => [l.index, l]));
  // While a take of a line is being recorded, a line playing would be recorded too (CorrectedLine).
  const waits = line.voice.recordingLine !== null;
  return (
    <View style={{ gap: space.m }}>
      {chat.lines.map((l, i) => {
        if (l.speaker === 'them') return <TheirSaid key={i} index={i} turn={l.turn} name={name} waits={waits} onPlay={() => onPlay(l.turn)} {...line} />;
        const result = judged.get(i);
        return (
          <View key={i} style={{ ...myBubble(c), width: '88%' }}>
            {l.about ? <ThingPicture thing={inPicture({ ...chat, lines: chat.lines.slice(0, i) }, l.about)} /> : null}
            {result ? <SituationLineResult line={result} own={l.text} retry={chat.retry} {...line} /> : <SaidLine index={i} text={l.text} {...line} />}
            <TextButton label="Try again from here" disabled={waits} onPress={() => onTryAgain(i)} style={{ alignSelf: 'flex-start' }} />
          </View>
        );
      })}
    </View>
  );
}

function TheirSaid({ index, turn, name, waits, language, look, lang, onPlay }: Pick<LineLook, 'language' | 'look' | 'lang'> & { index: number; turn: SituationTurn; name: string; waits: boolean; onPlay: PlaySound }) {
  const c = useTheme();
  const { playing, loading, tap } = useSoundingButton();
  const [english, setEnglish] = useState(false);
  return (
    <View style={{ ...theirBubble(c), width: '88%' }}>
      <Text style={{ ...type.headline, color: c.onSpeakerB }}>{name}</Text>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <View style={{ flex: 1 }}>
          <TapSentence said={{ index, correction: false }} words={turn.words} language={language} english={turn.english} style={{ ...look, color: c.text }} segments={[{ text: turn.words.length ? turn.words.map((w) => w.text).join('') : turn.line, marked: false }]}>
            <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{turn.line}</Text>
          </TapSentence>
        </View>
        <View pointerEvents={waits ? 'none' : 'auto'} accessibilityElementsHidden={waits} style={{ opacity: waits ? 0.45 : 1 }}>
          <PlayDot label={`Play ${name}'s line`} playing={playing} loading={loading} onPress={() => tap(onPlay)} />
        </View>
      </View>
      {english ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{turn.english}</Text> : (
        <TextButton label="Show English" onPress={() => setEnglish(true)} style={{ alignSelf: 'flex-start' }} />
      )}
    </View>
  );
}
