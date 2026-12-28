import React from 'react';
import { View } from 'react-native';
import { Text } from './kit';
import type { PartCheck } from '../core/nounAnswer';
import { hasThai } from '../core/script';
import { radius, space, type, useTheme } from './theme';

/**
 * Under Type it's comparison on a noun's answer: the article and each extra (plural, genitive,
 * classifier) checked on its own (`checkNounTyped`), one row each. A word typed right is the first
 * row; one with a slip is the comparison above (`AnswerCheck`). Display only: the outline and the tap decide nothing here.
 */
export function NounParts({ parts, lang }: { parts: PartCheck[]; lang?: string }) {
  const c = useTheme();
  if (!parts.length) return null;
  const fill = { right: c.goodFill, almost: c.warningFill, wrong: c.dangerFill, missing: c.dangerFill } as const;
  return (
    <View style={{ gap: space.xs }}>
      {parts.map((p) => {
        const value = p.verdict === 'right' ? p.expected
          // A form has a box of its own, left empty; the article is typed with the word.
          : p.verdict === 'missing' ? p.label === 'article' ? `Left out: ${p.expected}` : `Left blank\n${p.expected}`
            : `${p.given} → ${p.expected}`;
        return (
          <View key={p.label} style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.s, backgroundColor: fill[p.verdict], borderRadius: radius.s, paddingVertical: space.xs, paddingHorizontal: space.m }}>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{p.label[0].toUpperCase() + p.label.slice(1)}</Text>
            <Text style={{ ...type.body, color: c.text, fontWeight: p.verdict === 'right' ? '400' : '600', flexShrink: 1, textAlign: 'right', ...(hasThai(value) ? { lineHeight: 28 } : null) }} accessibilityLanguage={lang}>{value}</Text>
          </View>
        );
      })}
    </View>
  );
}
