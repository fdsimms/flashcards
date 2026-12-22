import React from 'react';
import { View, type TextStyle } from 'react-native';
import { compareTyped } from '../core/typedCompare';
import type { Language } from '../reader/api';
import { LANGUAGES } from '../reader/languages';
import { Text } from './kit';
import { TapSentence } from './TapSentence';
import { type, useTheme } from './theme';
import { Parts } from './TypedDiff';

/**
 * A line said or written wrong, over the same line corrected, and why: what was wrong struck out, what
 * was missed picked out, and the correction's words tapped for their meaning (TapSentence). The short
 * form of `TypedDiff`, for a list of past corrections, where a heading over each half would say the same
 * thing down the page.
 */
export function CorrectionLines({ language, written, corrected, note }: { language: Language; written: string; corrected: string; note?: string }) {
  const c = useTheme();
  const lang = LANGUAGES[language].speech;
  const comparison = compareTyped(corrected, written);
  const said: TextStyle = { ...type.body, color: c.textSecondary };
  const right: TextStyle = { ...type.reading, color: c.text, fontWeight: '600' };
  return (
    <View style={{ gap: 2 }}>
      {written && !comparison.exact ? (
        <View accessible accessibilityLabel={`You said ${written}`} accessibilityLanguage={lang}>
          <Parts parts={comparison.typed} typed lang={lang} style={said} />
        </View>
      ) : null}
      <TapSentence
        language={language}
        english=""
        style={right}
        markStyle={{ color: c.goodInk, backgroundColor: c.goodFill }}
        segments={comparison.exact ? [{ text: corrected, marked: false }] : comparison.expected.map((p) => ({ text: p.text, marked: p.kind !== 'same' }))}
      >
        <Parts parts={comparison.expected} typed={false} lang={lang} style={right} />
      </TapSentence>
      {note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{note}</Text> : null}
    </View>
  );
}
