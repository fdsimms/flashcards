import React from 'react';
import { View } from 'react-native';
import { READABLE_WIDTH } from '../core/wide';
import { Text } from './kit';
import { RoundProgress } from './RoundProgress';
import { RoundScore } from './RoundScore';
import { radius, smooth, space, type, useTheme } from './theme';

/** How a skill card's round went, on its back over the rating buttons: the score, then what it was, and that the rating is the learner's. */
export function DrillScore({ results, total, allRight = 'All correct.' }: { results: readonly boolean[]; total: number; /** What to say when nothing was missed. */ allRight?: string }) {
  const c = useTheme();
  const right = results.filter(Boolean).length;
  return (
    <>
      <RoundScore right={right} asked={total} what="right" />
      <View style={{ alignSelf: 'stretch' }}><RoundProgress results={results} total={total} /></View>
      <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>
        {right === total ? allRight : total - right === 1 ? 'One miss.' : 'More than one miss.'}
        {'\n'}Tap the rating that fits.
      </Text>
    </>
  );
}

/** A question missed in a round answered by picking: what it was, what was picked instead, and a button to hear it. */
export function MissedRow({ answer, speech, under, play }: { answer: string; /** The language `answer` is in, for VoiceOver. */ speech?: string; under?: string; play: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', gap: space.m, backgroundColor: c.dangerFill, borderRadius: radius.m, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s }}>
      <View style={{ flex: 1, gap: 2 }}>
        <Text selectable accessibilityLanguage={speech} style={{ ...type.body, fontWeight: '700', color: c.text }}>{answer}</Text>
        {under ? <Text selectable style={{ ...type.footnote, color: c.textSecondary }}>{under}</Text> : null}
      </View>
      {play}
    </View>
  );
}

/**
 * The card's face when it comes up again with nothing left to ask that day.
 * No rating is outlined: nothing was asked, so nothing suggests one (the owner's choice, 23 December 2026).
 */
export function NothingLeftToAsk({ chip }: { chip: React.ReactNode }) {
  const c = useTheme();
  return (
    <View style={{ flex: 1, padding: space.xl, gap: space.xl, alignItems: 'center', justifyContent: 'center', width: '100%', maxWidth: READABLE_WIDTH, alignSelf: 'center' }}>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s }}>{chip}</View>
      <Text style={{ ...type.reading, color: c.textBody, textAlign: 'center' }}>You already got today's exercises right.</Text>
    </View>
  );
}
