import React, { useMemo } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { drillMood, drillPage, partsOf, type Drill } from '../../reader/picture/drill';
import { fitPad } from '../../reader/picture/fit';
import type { Chat } from '../../reader/situations';
import { useTheme } from '../theme';
import { DrillPad } from './DrillPad';
import { PartsStrip } from './PartsStrip';
import { PadBands } from './PictureBands';

/** Over the lines of a drill, where it stays while they scroll: a bar for each use and one for all of them mixed, then the tutor and her notepad. */
export function DrillTalk({ chat, drill, keyboard }: { chat: Chat; drill: Drill; keyboard: number }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  const { only, wide } = fitPad({ width, height, textScale: fontScale, keyboard });
  const { page, mood, parts } = useMemo(() => ({ page: drillPage(chat, drill), mood: drillMood(chat), parts: partsOf(chat, drill) }), [chat, drill]);
  const at = parts.findIndex((p) => p.now), name = parts[at]?.name ?? 'All done';
  return (
    <View style={{ borderBottomWidth: 2, borderColor: c.cards?.edge ?? c.border }}>
      {only ? null : <PartsStrip parts={parts} at={at} name={name} label={at < 0 ? 'The drill is over.' : `${name}. Part ${at + 1} of ${parts.length} of the drill.`} />}
      <View>
        <PadBands only={only} />
        <DrillPad page={page} drill={drill} mood={mood} only={only} label style={{ width: wide, maxWidth: '100%', alignSelf: 'center' }} />
      </View>
    </View>
  );
}
