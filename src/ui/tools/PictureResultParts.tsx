import React, { useCallback } from 'react';
import { View } from 'react-native';
import { Text } from '../kit';
import { PlayDot } from '../PlayCircle';
import { TapSentence } from '../TapSentence';
import { radius, smooth, space, type, useTheme } from '../theme';
import { useSoundingButton } from '../useSoundingButton';
import type { LineLook } from './SituationLineResult';

/** One of the two scores: how many of how many, what they are, and the time before's when this is a second try. */
export function Score({ n, of, what, before }: { n: number; of: number; what: string; before?: string }) {
  const c = useTheme();
  const last = before === undefined ? null : `Last time ${before}`;
  return (
    <View accessible accessibilityLabel={[`${n} of ${of} ${what}`, last].filter(Boolean).join('. ')} style={{ flex: 1, alignItems: 'center', gap: 2 }}>
      <Text style={{ ...type.title, color: c.text }}>{`${n} of ${of}`}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{what}</Text>
      {last ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{last}</Text> : null}
    </View>
  );
}

/** How to say something the learner could have said: the line to hear and read, with its English under it, or `plain` where that's known. */
export function Said({ line, english, plain, language, look, lang, voice }: Pick<LineLook, 'language' | 'look' | 'lang' | 'voice'> & { line: string; english: string; plain?: boolean }) {
  const c = useTheme();
  const { playing, loading, tap } = useSoundingButton();
  // The voice stops itself when another line takes the turn; there's nothing of this one's own to stop.
  const stop = useCallback(() => undefined, []);
  const waits = voice.recordingLine !== null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
      <View style={{ flex: 1, gap: space.xs }}>
        <TapSentence language={language} english={english} style={{ ...look, color: c.text }} segments={[{ text: line, marked: false }]}>
          <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{line}</Text>
        </TapSentence>
        {plain ? null : <Text style={{ ...type.subhead, color: c.textSecondary }}>{english}</Text>}
      </View>
      <View pointerEvents={waits ? 'none' : 'auto'} accessibilityElementsHidden={waits} style={{ opacity: waits ? 0.45 : 1 }}>
        <PlayDot label={plain ? `Play ${line}` : `Play how to say: ${english}`} playing={playing} loading={loading} onPress={() => tap(() => { voice.claim(stop); return voice.play(line); })} />
      </View>
    </View>
  );
}

/** Something to know about the line over it or under it. */
export function Note({ text }: { text: string }) {
  const c = useTheme();
  return <View style={{ backgroundColor: c.accentFill, borderRadius: radius.m, ...smooth, paddingVertical: space.s, paddingHorizontal: space.m }}><Text style={{ ...type.subhead, color: c.text }}>{text}</Text></View>;
}
