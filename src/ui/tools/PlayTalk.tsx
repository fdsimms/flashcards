import React, { useMemo, useState } from 'react';
import { useWindowDimensions, View } from 'react-native';
import { fitPad, fitStage } from '../../reader/picture/fit';
import { TUTOR } from '../../reader/picture/lesson';
import { PAD_HEIGHT, PAD_TOP, PAD_WIDTH } from '../../reader/picture/pad';
import { goalNow, howSaid, padMood, playPage, thereMood, type PlayPage, type RolePlay } from '../../reader/picture/play';
import { STAGE_HEIGHT, STAGE_WIDTH } from '../../reader/picture/stage';
import type { Chat } from '../../reader/situations';
import { Text } from '../kit';
import { hairline, space, type, useTheme } from '../theme';
import { Dream } from './Dream';
import { PadBands, StageBands } from './PictureBands';
import { PlayPad } from './PlayPad';
import { StageView } from './StageView';

/**
 * Over the lines of a role-play with the tutor (src/reader/picture/play.ts), where it stays while they scroll: her table with what there is
 * to get done, the place once they've gone there (`away`), and her table again to go over it. The way there and back is a dream (Dream.tsx).
 */
export function PlayTalk({ chat, play, away, keyboard }: { chat: Chat; play: RolePlay; away: boolean; keyboard: number }) {
  const c = useTheme();
  const { width, height, fontScale } = useWindowDimensions();
  // The page can be narrower than the window.
  const [page, setPage] = useState(width);
  const wide = Math.min(page, width), pad = fitPad({ width: wide, height, textScale: fontScale, keyboard }), stage = fitStage({ width: wide, height, keyboard });
  const now = useMemo(() => {
    const lines = { lines: chat.lines };
    return { pad: playPage(lines, play), padMood: padMood(lines, play), mood: thereMood(lines, play), goal: goalNow(lines, play) };
  }, [chat.lines, play]);
  const line = away ? null : under(now.pad);
  return (
    <View onLayout={(e) => setPage(e.nativeEvent.layout.width)} style={{ borderBottomWidth: 2, borderColor: c.cards?.edge ?? c.border }}>
      <Dream away={away} wide={wide} tall={(there) => (there ? (stage * STAGE_HEIGHT) / STAGE_WIDTH : (pad.wide * (PAD_HEIGHT - (pad.only ? PAD_TOP : 0))) / PAD_WIDTH)}>
        {(there) => (there ? (
          <View>
            <StageBands stage={play.stage} />
            <StageView stage={play.stage} drawings={play.drawings} mood={now.mood} label={`${play.title}. ${play.who}.`} style={{ width: stage, maxWidth: '100%', alignSelf: 'center' }} />
          </View>
        ) : (
          <View>
            <PadBands only={pad.only} />
            <PlayPad page={now.pad} play={play} mood={now.padMood} only={pad.only} label style={{ width: pad.wide, maxWidth: '100%', alignSelf: 'center' }} />
          </View>
        ))}
      </Dream>
      {away ? <GoalNow goal={now.goal} of={play.goals.length} /> : line ? (
        <Text style={{ ...type.subhead, color: c.text, textAlign: 'center', paddingHorizontal: space.l, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>{line}</Text>
      ) : null}
    </View>
  );
}

/** What goes under the pad: what's off in the line, once that has been asked for, and how the last one went. */
const under = (page: PlayPage): string | null => (page.page === 'fix' ? page.note ?? null : page.page === 'over' ? howSaid(page.how) || null : null);

function GoalNow({ goal, of }: { goal: { at: number; goal: string } | null; of: number }) {
  const c = useTheme();
  return (
    <View accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s, paddingHorizontal: space.l, paddingVertical: space.s, borderTopWidth: hairline, borderTopColor: c.border }}>
      {goal ? <Text style={{ ...type.footnote, fontWeight: '700', color: c.accentInk }}>{`${goal.at} of ${of}`}</Text> : null}
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.text, flex: 1, textAlign: goal ? 'left' : 'center' }}>{goal ? goal.goal : `You got everything done. Go back to ${TUTOR.name} when you're ready.`}</Text>
    </View>
  );
}

/** Between the lines said in the place and the ones at her table. */
export function BackAtTable() {
  const c = useTheme();
  return <Text accessibilityRole="header" style={{ ...type.footnote, fontWeight: '600', color: c.textSecondary, textAlign: 'center', paddingVertical: space.s }}>{`Back with ${TUTOR.name}`}</Text>;
}
