import React from 'react';
import { View } from 'react-native';
import { nothing } from '../core/ghost';
import type { Subject } from '../wanikani/subjects';
import { Ghost } from './Ghost';
import { Button, TextInput } from './kit';
import { CountCard, CountsRow } from './ReviewCounts';
import { FOOTER_BUTTON_HEIGHT, LINE_HEIGHT } from './ReviewFooter';
import { buttonShape, footerGap, space, type, useTheme } from './theme';
import { SubjectCard } from './WaniKaniCard';

const SAMPLE: Subject = {
  id: 0, type: 'vocabulary', level: 10, characters: '言葉', meanings: [], auxiliaryMeanings: [], readings: [], meaningMnemonic: '', contextSentences: [], audio: [],
  partsOfSpeech: [], componentIds: [], srsId: 0, lessonPosition: 0, hidden: false, url: '',
};

/** WaniKani's study screen before its items are read: the count and the card, plain, since which kind comes first isn't known. */
export function WaniKaniSkeleton() {
  const c = useTheme();
  return (
    <Ghost style={{ flex: 1 }}>
      <CountsRow progress={0}><CountCard value={24} label="remaining" color={c.countDue} /></CountsRow>
      <SubjectCard subject={SAMPLE} labels={['Vocabulary', 'Level 10']} parts={[]} showMeaning={false} showReading={false} synonyms={[]} lesson={false} compact={false} contentKey="loading" kind="meaning" waiting={23} />
    </Ghost>
  );
}

/** Its footer: the box to type in and Check, or Show answer, by the learner's own setting (`typed`). */
export function WaniKaniFooterSkeleton({ typed }: { typed: boolean }) {
  const c = useTheme();
  return (
    <Ghost quiet>
      {/* The Last answer line's room, empty until something has been answered. */}
      <View style={{ height: LINE_HEIGHT, marginBottom: footerGap(c) }} />
      {typed ? (
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <TextInput style={{ fontSize: type.reading.fontSize, ...buttonShape(c), borderWidth: 1, flex: 1, minWidth: 0, minHeight: FOOTER_BUTTON_HEIGHT, backgroundColor: c.surface, borderColor: c.controlEdge }} />
          <Button label="Check" onPress={nothing} style={{ minWidth: 104, minHeight: FOOTER_BUTTON_HEIGHT }} />
        </View>
      ) : <Button label="Show answer" onPress={nothing} style={{ minHeight: FOOTER_BUTTON_HEIGHT }} />}
    </Ghost>
  );
}
