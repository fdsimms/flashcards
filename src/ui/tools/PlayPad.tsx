import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { PAPER } from '../../reader/picture/pad';
import { fitLine, padWords } from '../../reader/picture/padLine';
import type { Mood } from '../../reader/picture/people';
import { playPageSaid, type PlayPage, type RolePlay } from '../../reader/picture/play';
import { Icon } from '../kit';
import { Ink, Note, PadFrame, Slip, type PadRoom } from './PadView';

/** The tutor's notepad in a role-play (src/reader/picture/play.ts): what there is to get done before they go, and the line to put right once they're back. */
export function PlayPad({ page, play, mood, only, label, style }: { page: PlayPage; play: RolePlay; mood: Mood; only?: boolean; /** VoiceOver says what's on it. */ label?: boolean; style?: StyleProp<ViewStyle> }) {
  return (
    <PadFrame title={play.back ? 'Go over it' : play.title} mood={mood} only={only} label={label ? playPageSaid(page, play) : undefined} style={style}>
      {(room) => (page.page === 'goals' ? <Goals goals={play.goals} done={page.done} {...room} /> : page.page === 'over' && page.none ? <Ink size={Math.max(15, 4.8 * room.u)}>Nothing to fix this time</Ink> : <Line page={page} {...room} />)}
    </PadFrame>
  );
}

function Goals({ goals, done, u, readable }: PadRoom & { goals: readonly string[]; done: readonly number[] }) {
  const size = Math.max(readable ? 13 : 0, 4.3 * u), box = 6 * u;
  return (
    <View style={{ alignSelf: 'stretch', paddingHorizontal: 4 * u, gap: 1.8 * u }}>
      {goals.map((goal, i) => {
        const did = done.includes(i + 1);
        return (
          <View key={goal} style={{ flexDirection: 'row', alignItems: 'center', gap: 2.6 * u }}>
            <View style={{ width: box, height: box, borderRadius: 1.6 * u, borderWidth: 2, borderColor: did ? PAPER.own : PAPER.quiet, backgroundColor: did ? PAPER.own : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
              {did ? <Icon name="checkmark" size={box * 0.58} color={PAPER.sheet} /> : null}
            </View>
            {readable ? <Ink size={size} bold style={{ flex: 1, textAlign: 'left' }}>{goal}</Ink> : <View style={{ flex: 1, height: 1.6 * u, borderRadius: u, backgroundColor: PAPER.line }} />}
          </View>
        );
      })}
    </View>
  );
}

function Line({ page, u, small, readable }: PadRoom & { page: Exclude<PlayPage, { page: 'goals' }> }) {
  const fixing = page.page === 'fix', note = Math.max(13, 3.9 * u), words = padWords(page.words), right = !fixing || page.told;
  const { size, glossed, gap } = fitLine(words, { wide: 90 * u, tall: (fixing ? 20 : 27) * u, small });
  return (
    <>
      {fixing && readable ? <Note size={note}>{page.told ? 'Say it like this' : 'What would you change?'}</Note> : null}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: gap, rowGap: gap }}>
        {words.map((w, i) => <Slip key={i} word={w.text} under={glossed && readable ? w.gloss || ' ' : undefined} size={size} small={small} gold={right} tight />)}
      </View>
    </>
  );
}
