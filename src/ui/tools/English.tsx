import React from 'react';
import { Text } from '../kit';
import { type, useTheme } from '../theme';

/** What a sentence says in English, quietly under it. Nothing for one nobody gave. */
export function English({ text }: { text: string | undefined }) {
  const c = useTheme();
  return text ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{text}</Text> : null;
}
