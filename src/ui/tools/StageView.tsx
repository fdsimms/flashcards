import React, { useMemo } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { STAGE_HEIGHT, STAGE_WIDTH, stageSvg, type Drawings, type Stage } from '../../reader/picture/stage';
import { Layer } from './PictureView';

/** The tutor in costume, in the place of a role-play (src/reader/picture/stage.ts). `label` is what VoiceOver says; without it, it's passed over. */
export function StageView({ stage, drawings, mood, label, style }: { stage: Stage; drawings: Drawings; mood?: Stage['mood']; label?: string; style?: StyleProp<ViewStyle> }) {
  const xml = useMemo(() => stageSvg(stage, drawings, mood), [stage, drawings, mood]);
  return (
    <View accessible={!!label} accessibilityRole="image" accessibilityLabel={label} accessibilityElementsHidden={!label} style={[{ width: '100%', aspectRatio: STAGE_WIDTH / STAGE_HEIGHT, overflow: 'hidden' }, style]}>
      <Layer xml={xml} />
    </View>
  );
}
