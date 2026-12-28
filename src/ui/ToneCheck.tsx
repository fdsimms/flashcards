import React from 'react';
import { View } from 'react-native';
import { Text } from './kit';
import { toneCheckLabel, toneVerdict, type SyllableCheck } from '../core/toneCheck';
import { hairline, radius, space, type, useTheme } from './theme';

/**
 * The tone check under Record yourself's pitch line (src/core/toneCheck.ts): each syllable of a Thai
 * word, its tone, and whether the take runs close to the card's recording there, or that the pitch
 * wasn't clear enough to say. A guide, never a score or a rating.
 */
export const TONE_GUIDE = 'The tone check is a guide, not a score: a creaky or quiet take can throw it.';

export function ToneCheck({ checks, bare }: { checks: readonly SyllableCheck[]; /** Without the line under it, where the screen says it elsewhere (`TONE_GUIDE`). */ bare?: boolean }) {
  const c = useTheme();
  if (!checks.length) return null;
  return (
    <View style={{ gap: space.s }} accessible accessibilityLabel={`Tone check. ${toneCheckLabel(checks)}.`}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.s }}>
        {checks.map((check, i) => {
          const different = check.verdict === 'different';
          return (
            <View
              key={`${check.syllable}:${i}`}
              style={{
                flexGrow: 1, flexBasis: 90, alignItems: 'center', gap: 2, padding: space.s, borderRadius: radius.m,
                backgroundColor: c.fill, borderWidth: hairline * 2, borderColor: different ? c.danger : 'transparent',
              }}
            >
              <Text style={{ ...type.callout, fontWeight: '600', color: c.text }}>{check.syllable}</Text>
              <Text style={{ ...type.caption, color: c.textSecondary, textAlign: 'center' }}>{`${check.tone} tone`}</Text>
              <Text style={{ ...type.caption, fontWeight: '700', textAlign: 'center', color: check.verdict === 'unclear' ? c.textSecondary : different ? c.danger : c.goodInk }}>{toneVerdict[check.verdict]}</Text>
            </View>
          );
        })}
      </View>
      {bare ? null : <Text style={{ ...type.footnote, color: c.textSecondary }}>A guide, not a score: a creaky or quiet take can throw it. It never changes how a card is rated.</Text>}
    </View>
  );
}
