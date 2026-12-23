import React from 'react';
import { THAI_TEXT_CHOICES, thaiParts, type ThaiTextSize } from '../core/script';
import { Text } from './kit';

/** A run of a sentence with its Thai at the Thai text size setting, for inside a `Text` whose line height is `thaiLineHeight`'s. */
export function thaiSized(text: string, size: ThaiTextSize): React.ReactNode {
  const { fontSize } = THAI_TEXT_CHOICES.find((c) => c.value === size) ?? THAI_TEXT_CHOICES[1];
  return thaiParts(text).map((p, i) => (p.thai ? <Text key={i} style={{ fontSize }}>{p.text}</Text> : p.text));
}

/** The line height of a paragraph holding `thaiSized` runs: `own`, or more where its Thai needs it. */
export function thaiLineHeight(text: string, size: ThaiTextSize, own: number): number {
  return thaiParts(text).some((p) => p.thai) ? Math.max(own, (THAI_TEXT_CHOICES.find((c) => c.value === size) ?? THAI_TEXT_CHOICES[1]).lineHeight) : own;
}
