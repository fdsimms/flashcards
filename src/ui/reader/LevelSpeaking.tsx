import React from 'react';
import type { Language } from '../../reader/api';
import { speakingSpeed } from '../../reader/talk';
import { Card, Section, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { useTalkState } from '../tools/useTalks';
import { Headline } from './LevelHeadline';

/** How fast the learner speaks, from One-minute talks finished on this phone (src/reader/talk.ts). Not shown until one has been. */
export function SpeakingSection({ language }: { language: Language }) {
  const c = useTheme();
  const speed = speakingSpeed(useTalkState()?.runs[language]);
  if (!speed) return null;
  return (
    <Section title="How fast you speak">
      <Card style={{ gap: space.s }}>
        {speed.now === undefined ? null : <Headline figure={String(speed.now)} of="words a minute" />}
        {speed.lines.map((line) => <Text key={line} style={{ ...(speed.now === undefined ? type.subhead : type.footnote), color: c.textSecondary }}>{line}</Text>)}
      </Card>
    </Section>
  );
}
