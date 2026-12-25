import React, { useState } from 'react';
import { View } from 'react-native';
import type { Retry } from '../../reader/situations';
import { Text, TextButton } from '../kit';
import { PlayDot } from '../PlayCircle';
import { radius, smooth, space, type, useTheme } from '../theme';
import { useSoundingButton, type PlaySound } from '../useSoundingButton';
import type { TextLook } from './SituationLineResult';

/**
 * Where a conversation was picked up again (`tryAgain`): a line saying so, and until the owner has said their
 * new line, what they said there last time behind a tap, corrected when Claude corrected it. It waits for the tap
 * because coming up with the better line is the practice.
 */
export function SituationRetry({ retry, waiting, look, lang, onPlay }: {
  retry: Retry;
  /** The new line hasn't been said yet. */
  waiting: boolean;
  look: TextLook;
  lang: string;
  /** Says the corrected line aloud. */
  onPlay: (text: string) => ReturnType<PlaySound>;
}) {
  const c = useTheme();
  const [shown, setShown] = useState(false);
  const { playing, loading, tap } = useSoundingButton();
  const { corrected } = retry;
  return (
    <View style={{ gap: space.m }}>
      <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary, textAlign: 'center' }}>Trying again from here</Text>
      {!waiting ? null : shown ? (
        <View style={{ backgroundColor: c.fill, borderRadius: radius.l, ...smooth, padding: space.m, gap: space.xs }}>
          <Text style={{ ...type.overline, color: c.textSecondary }}>{corrected ? 'Last time, corrected' : 'Last time'}</Text>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Text accessibilityLanguage={lang} style={{ ...look, color: c.text, flex: 1 }}>{corrected ?? retry.said}</Text>
            {corrected ? <PlayDot label="Play the corrected line" playing={playing} loading={loading} onPress={() => tap(() => onPlay(corrected))} /> : null}
          </View>
          {retry.english ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{`In English: “${retry.english}”`}</Text> : null}
        </View>
      ) : <TextButton label="Show what you said last time" onPress={() => setShown(true)} style={{ alignSelf: 'center' }} />}
    </View>
  );
}
