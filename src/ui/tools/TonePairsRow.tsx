import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { canDecode } from '../../../modules/audio-samples';
import type { Language } from '../../reader/api';
import { SHAPE } from '../../reader/picture/fit';
import { sideBySide } from '../../reader/picture/pairParts';
import { pairsAbout, PAIRS_TITLE } from '../../reader/picture/tonePairs';
import { friendIn, GameRow } from './PictureStart';
import { Layer } from './PictureView';

/** Whether Which one did you say? can be played in `language` here: Thai only, and only in a build that can measure a voice's pitch. */
export const canPlayPairs = (language: Language): boolean => language === 'th' && canDecode;

/** Which one did you say? (TonePairs.tsx) in Situations' list, under the games with a picture. */
export function TonePairsRow({ language }: { language: Language }) {
  const xml = useMemo(() => sideBySide('tiger', 'shirt'), []);
  if (!canPlayPairs(language)) return null;
  return (
    <GameRow
      title={PAIRS_TITLE}
      about={pairsAbout(friendIn(language).name)}
      onPress={() => router.push('/tone-pairs')}
      picture={(style) => <View accessibilityElementsHidden style={[{ aspectRatio: SHAPE, overflow: 'hidden' }, style]}><Layer xml={xml} /></View>}
    />
  );
}
