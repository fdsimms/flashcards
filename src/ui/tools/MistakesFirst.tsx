import { usePreventRemove } from 'expo-router';
import React, { useRef } from 'react';
import { View } from 'react-native';
import type { Correction, Language } from '../../reader/api';
import { chanceLine, getRightTitle } from '../../reader/corrections';
import { Text } from '../kit';
import { PlayDot } from '../PlayCircle';
import type { CardMotion } from '../SwipeCard';
import { hairline, space, type, useTheme } from '../theme';
import { useSoundingButton } from '../useSoundingButton';
import type { ToolScreenProps } from './index';
import { FootButton, PracticeCard } from './PracticeCard';
import { EarlierMistake, leftToGet, type Earlier } from './SituationEarlier';
import { ToolScreen } from './ToolScreen';
import { useCorrectedVoice, type CorrectedVoice } from './useCorrectedVoice';

/**
 * Before an evening at the bar, a Just talk call or a scene played again: the mistakes to get right this time, a page of its own once a way to start was picked
 * (the owner's choice from a mock, 1 January 2027, over putting them on the start screen, which is about who's there;
 * the same page for Just talk and Play it again, the same day). Only when there's one not said right yet. Back goes to where it was started from.
 */
export function MistakesFirst({ tool, repo, readerApi, language, onLanguage, earlier, tonight, go, onGo, onBack }: Pick<ToolScreenProps, 'tool' | 'repo' | 'readerApi'> & {
  language: Language;
  onLanguage: (l: Language) => void;
  earlier: Earlier;
  /** Before an evening at the bar. */
  tonight: boolean;
  /** What its button says. */
  go: string;
  onGo: () => void;
  onBack: () => void;
}) {
  const c = useTheme();
  const motion = useRef<CardMotion | null>(null);
  const voice = useCorrectedVoice({ repo, readerApi, language });
  // Not a screen of its own, so Back would leave Situations.
  usePreventRemove(true, onBack);
  const { shown } = earlier;
  const left = leftToGet(earlier);
  const front = (
    <View style={{ gap: space.l }}>
      <View style={{ gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{getRightTitle(left)}</Text>
        {left ? <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center' }}>{chanceLine(left, tonight)}</Text> : null}
      </View>
      {shown.map((e) => (
        <View key={e.id} style={{ borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.l }}>
          <EarlierMistake language={language} correction={e} earlier={earlier} play={<PlayIt correction={e} voice={voice} />} />
        </View>
      ))}
    </View>
  );
  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={onLanguage}
      shown={false}
      onRandomize={() => undefined}
      onShow={() => undefined}
      onMark={() => undefined}
      fill
      footer={<FootButton label={go} onPress={onGo} />}
    >
      <PracticeCard questionKey="mistakes" cardKey="mistakes" swipe={false} motion={motion} onMark={() => {}} front={front} />
    </ToolScreen>
  );
}

/** The corrected line, said aloud. */
function PlayIt({ correction, voice }: { correction: Correction; voice: CorrectedVoice }) {
  const { playing, loading, tap } = useSoundingButton();
  return <PlayDot label="Play the corrected line" playing={playing} loading={loading} onPress={() => tap(() => voice.play(correction.corrected))} />;
}
