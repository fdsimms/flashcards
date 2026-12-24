import { useRouter } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { fixesToUse, type TalkNow } from '../../reader/talk';
import { Card, Help, Text } from '../kit';
import { TapSentence } from '../TapSentence';
import { footerGap, space, type, useTheme } from '../theme';
import { FootButton } from './PracticeCard';
import { TalkQuestions, TalkTop } from './TalkParts';

/**
 * Before a One-minute talk: the topic and its day, a few ideas, and from the second day what to say right this time.
 * `problem` is why the last try wasn't kept; `children` is the last day's talk still being checked.
 */
export function TalkBefore({ now, today, language, problem, children }: { now: TalkNow; today: string; language: Language; problem: string | null; children?: React.ReactNode }) {
  const c = useTheme();
  const fixes = fixesToUse(now, today);
  return (
    <>
      <TalkTop now={now} />
      <TalkQuestions questions={now.topic.questions} />
      {fixes ? (
        <Card style={{ gap: space.m }}>
          <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary }}>{fixes.label}</Text>
          {fixes.fixes.map((f) => (
            <View key={f.said} style={{ gap: 2 }}>
              <TapSentence language={language} english={f.english} style={{ ...type.reading, color: c.text, fontWeight: '600' }} segments={[{ text: f.corrected, marked: false }]}>
                <Text accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.reading, color: c.text, fontWeight: '600' }}>{f.corrected}</Text>
              </TapSentence>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{f.english}</Text>
            </View>
          ))}
        </Card>
      ) : children}
      {problem ? <Text accessibilityLiveRegion="polite" style={{ ...type.footnote, color: c.danger, textAlign: 'center' }}>{problem}</Text> : null}
    </>
  );
}

/** Start and Another topic; without a way to hear the language, the button that turns it on. */
export function TalkStart({ canHear, busy, onStart, onAnother }: { canHear: boolean; busy: boolean; onStart: () => void; onAnother: () => void }) {
  const c = useTheme();
  const router = useRouter();
  return (
    <View style={{ gap: footerGap(c) }}>
      {canHear ? <FootButton label="Start" busy={busy} onPress={onStart} /> : (
        <>
          <FootButton label="Open Speaking settings" onPress={() => router.push('/speaking')} />
          <Help>A talk needs Answer by speaking for this language.</Help>
        </>
      )}
      <FootButton variant="secondary" label="Another topic" disabled={busy} onPress={onAnother} />
    </View>
  );
}
