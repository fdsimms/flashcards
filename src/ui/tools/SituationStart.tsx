import React from 'react';
import { View } from 'react-native';
import type { Correction, Language, SituationFocus } from '../../reader/api';
import { didItText, rightText, type PastScene } from '../../reader/sceneHistory';
import { Text, TextButton } from '../kit';
import { space, type, useTheme } from '../theme';
import { FromLastTime } from './SituationEarlier';

/**
 * A scene's start screen, as the front of its card: what will happen, and for one done before, how it went and
 * that one thing will be different this time (which thing is for the learner to find out while they talk).
 */
export function SituationStart({ scene, past, focus, language, earlier, now, dayStartsAtHour, onFresh }: {
  scene: string;
  /** The last time it was done, when it's to be done again with the same person. */
  past?: PastScene;
  focus?: SituationFocus;
  language: Language;
  earlier: readonly Correction[];
  now: Date;
  dayStartsAtHour: number;
  /** Starts the scene over with someone new; none for one that hasn't been done. */
  onFresh?: () => void;
}) {
  const c = useTheme();
  const line = { ...type.subhead, color: c.textSecondary, textAlign: 'center', maxWidth: 280 } as const;
  const right = past ? rightText(past) : undefined;
  return (
    <View style={{ gap: space.m, alignItems: 'center' }}>
      <Text style={{ ...type.overline, color: c.textSecondary }}>{past ? 'Do this one again' : 'Your scene'}</Text>
      <Text selectable maxFontSizeMultiplier={1.4} style={{ ...type.largeTitle, fontSize: 36, color: c.text, textAlign: 'center' }}>{scene}</Text>
      {past ? (
        <View style={{ gap: space.xs, alignItems: 'center' }}>
          <Text style={line}>{didItText(past, now, dayStartsAtHour)}</Text>
          {right ? <Text style={line}>{right}</Text> : null}
          <Text style={{ ...line, color: c.text }}>This time, one thing will be different.</Text>
        </View>
      ) : (
        <Text style={line}>Claude plays the other person using words from your deck, and tells you at the end what to fix.</Text>
      )}
      {focus ? <Text style={{ ...line, color: c.text }}>{`Practicing: ${focus.title}. Claude works it into the scene and comments on how you used it at the end.`}</Text> : null}
      {past && onFresh ? <TextButton label="Start over with someone new" onPress={onFresh} /> : null}
      {earlier.length ? <View style={{ alignSelf: 'stretch', paddingTop: space.m }}><FromLastTime language={language} earlier={earlier} /></View> : null}
    </View>
  );
}
