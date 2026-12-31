import { router } from 'expo-router';
import React, { useMemo } from 'react';
import { View } from 'react-native';
import { canDecode } from '../../../modules/audio-samples';
import type { Language } from '../../reader/api';
import { SHAPE } from '../../reader/picture/fit';
import { sideBySide } from '../../reader/picture/pairParts';
import { PAIRS_TITLE } from '../../reader/picture/tonePairs';
import { friendIn, GameRow } from './PictureStart';
import { Layer } from './PictureView';

/** Which one did you say? (TonePairs.tsx) in Situations' list, under the games with a picture. Thai only, and only in a build that can measure a voice's pitch. */
export function TonePairsRow({ language }: { language: Language }) {
  const xml = useMemo(() => sideBySide('tiger', 'shirt'), []);
  if (language !== 'th' || !canDecode) return null;
  return (
    <GameRow
      title={PAIRS_TITLE}
      about={`${friendIn(language).name} draws the word you say. With the wrong tone, it's a different word.`}
      onPress={() => router.push('/tone-pairs')}
      picture={(style) => <View accessibilityElementsHidden style={[{ aspectRatio: SHAPE, overflow: 'hidden' }, style]}><Layer xml={xml} /></View>}
    />
  );
}
