import React from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { comparedTalks, fixesHeading, isCorrected, type TalkDay, type TalkFix, type TalkNow } from '../../reader/talk';
import { LANGUAGES } from '../../reader/languages';
import { Card, Text } from '../kit';
import { NotAMistake } from '../NotAMistake';
import { hairline, space, type, useTheme } from '../theme';
import { CorrectedLine } from './CorrectedLine';
import type { ToolScreenProps } from './index';
import { TalkChecking, TalkComparison, TalkTop } from './TalkParts';
import { useFixTakes } from './talkSound';
import { useCorrectedVoice } from './useCorrectedVoice';

/**
 * A One-minute talk once it's done: on the first two days the one or two things to say right the next time, and on
 * the third, and the time it comes back, how it compares. While the server is still working the numbers the phone
 * has are already there. Nothing here rates a card.
 */
export function TalkAfter({ now, done, language, checking, failed, onRetry, onMark, repo, readerApi }: {
  now: TalkNow;
  done: TalkDay;
  language: Language;
  /** The words are being counted and corrected, or why they weren't. */
  checking: boolean;
  failed: string | null;
  onRetry: () => void;
  /** Says that a fix was no mistake, or takes that back. */
  onMark: (fix: TalkFix, dismissed: boolean) => void;
} & Pick<ToolScreenProps, 'repo' | 'readerApi'>) {
  const compared = comparedTalks(now);
  const waiting = done.words === undefined;
  return (
    <>
      <TalkTop now={now} />
      {compared ? <TalkComparison compared={compared} /> : null}
      {waiting ? <TalkChecking what={isCorrected(now.day) ? 'Checking what you said' : 'Counting your words'} checking={checking} failed={failed} onRetry={onRetry} /> : null}
      {!waiting && isCorrected(now.day) ? <TalkFixes key={done.at} talk={done} language={language} onMark={onMark} repo={repo} readerApi={readerApi} /> : null}
    </>
  );
}

function TalkFixes({ talk, language, onMark, repo, readerApi }: { talk: TalkDay; language: Language; onMark: (fix: TalkFix, dismissed: boolean) => void } & Pick<ToolScreenProps, 'repo' | 'readerApi'>) {
  const c = useTheme();
  const voice = useCorrectedVoice({ repo, readerApi, language });
  const takes = useFixTakes(talk);
  if (!talk.fixes.length) {
    return (
      <Card style={{ gap: space.xs }}>
        <Text style={{ ...type.headline, color: c.text }}>Nothing to fix</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>Next time, try to say a little more.</Text>
      </Card>
    );
  }
  return (
    <Card style={{ gap: space.l }}>
      <Text accessibilityRole="header" style={{ ...type.overline, color: c.textSecondary }}>{fixesHeading(talk.fixes)}</Text>
      {talk.fixes.map((f, i) => (
        <View key={f.said} style={{ gap: space.s, ...(i ? { borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.l } : {}) }}>
          {f.dismissed ? <Text selectable accessibilityLanguage={LANGUAGES[language].speech} style={{ ...type.reading, color: c.text }}>{f.said}</Text> : <CorrectedLine line={{ index: i, corrected: f.corrected, corrected_english: f.english }} own={f.said} language={language} take={takes[i]} voice={voice}>
            {f.note ? <Text style={{ ...type.footnote, color: c.textSecondary }}>{f.note}</Text> : null}
          </CorrectedLine>}
          {f.correction === undefined ? null : <NotAMistake dismissed={!!f.dismissed} onChange={(on) => onMark(f, on)} />}
        </View>
      ))}
    </Card>
  );
}
