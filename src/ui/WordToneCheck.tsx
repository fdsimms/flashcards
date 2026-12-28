import React from 'react';
import { View } from 'react-native';
import { Text } from './kit';
import { toneChip } from '../core/norwegianTones';
import { wordToneLabel, wordToneShape, type WordTone, type WordToneCheck as Check } from '../core/wordTone';
import { radius, space, type, useTheme } from './theme';

/**
 * The word tone check under Record yourself's pitch line (src/core/wordTone.ts): a Norwegian word's tone
 * in the tone dictionary (src/core/norwegianTones.ts), in the card's native speaker recording and in the take, tone 1 or
 * tone 2, and whether the take's matches. A guide, never a score or a rating.
 */
export const WORD_TONE_GUIDE = "The word tone check is a guide, not a score: these are East Norwegian's tones.";

export function WordToneCheck({ check, withRecording, bare }: { check: Check; /** False where the take isn't compared with a recording, which leaves its row out. */ withRecording: boolean; /** Without the line under it, where the screen says it elsewhere (`WORD_TONE_GUIDE`). */ bare?: boolean }) {
  const c = useTheme();
  const different = check.verdict === 'different';
  return (
    <View style={{ gap: space.s, padding: space.s, borderRadius: radius.m, backgroundColor: c.fill }} accessible accessibilityLabel={`Word tone check. ${wordToneLabel(check)}`}>
      {check.dictionary.length ? (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m }}>
          <Text style={{ ...type.footnote, color: c.textSecondary, width: 76 }}>Dictionary</Text>
          <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, flexShrink: 1 }}>{toneChip(check.dictionary)}</Text>
        </View>
      ) : null}
      {withRecording ? <Row label="Recording" tone={check.recording} /> : null}
      <Row label="You" tone={check.yours} />
      <Text style={{ ...type.footnote, fontWeight: '600', color: check.verdict === 'unclear' ? c.textSecondary : different ? c.danger : c.goodInk }}>{wordToneLabel(check)}</Text>
      {bare ? null : (
        <Text style={{ ...type.footnote, color: c.textSecondary }}>
          A guide, not a score: these are East Norwegian's tones. It never changes how a card is rated.
        </Text>
      )}
    </View>
  );
}

function Row({ label, tone }: { label: string; tone: WordTone | undefined }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m }}>
      <Text style={{ ...type.footnote, color: c.textSecondary, minWidth: 76 }}>{label}</Text>
      <Text style={{ ...type.subhead, color: c.textSecondary, flexShrink: 1 }}>
        {tone ? <Text style={{ fontWeight: '600', color: c.text }}>{`Tone ${tone}`}</Text> : null}
        {tone ? `: ${wordToneShape(tone)}` : 'Pitch not clear enough to say'}
      </Text>
    </View>
  );
}
