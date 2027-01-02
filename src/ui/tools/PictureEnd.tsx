import React from 'react';
import { View } from 'react-native';
import type { SituationFeedback } from '../../reader/api';
import type { DrillUse } from '../../reader/picture/drill';
import type { ChatPicture } from '../../reader/picture/games';
import type { Chat } from '../../reader/situations';
import { space } from '../theme';
import type { AddingWords } from './AddWord';
import { BarResult } from './BarResult';
import { DifferenceResult } from './DifferenceResult';
import { DrillResult } from './DrillResult';
import { MovingResult } from './MovingResult';
import { PlayResult } from './PlayResult';
import { PictureButtons, PictureResult } from './PictureResult';
import { FootButton } from './PracticeCard';
import type { LineLook } from './SituationLineResult';
import { StallResult } from './StallResult';
import { TutorResult } from './TutorResult';

/** How it went for a conversation with a picture, over how its lines went, by which game it was. */
export function PictureEnd({ picture, onTell, onGoal, onDrill, ...rest }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { chat: Chat; picture: ChatPicture; feedback: SituationFeedback; /** When the feedback came. */ at?: number; /** At the bar and after a lesson: calls the friend to tell them about it. After a drill: to use what was drilled. */ onTell?: () => void; /** After a role-play: one of its goals got done after all, or didn't. */ onGoal?: (goal: number) => void; /** After a drill: another with only these uses. */ onDrill?: (uses: DrillUse[]) => void }) {
  if (picture.game === 'move') return <MovingResult day={picture} {...rest} />;
  if (picture.game === 'meet') return <BarResult meeting={picture} onTell={onTell} {...rest} />;
  if (picture.game === 'shop') return <StallResult shop={picture} {...rest} />;
  if (picture.game === 'lesson') return <TutorResult chat={rest.chat} tutoring={picture} over onTell={onTell} />;
  if (picture.game === 'play') return <PlayResult play={picture} onTell={onTell} onGoal={onGoal} {...rest} />;
  if (picture.game === 'drill') return <DrillResult chat={rest.chat} drill={picture} over onDrill={onDrill} onTell={onTell} />;
  if (picture.game === 'differ') return <DifferenceResult pictures={picture} {...rest} />;
  return <PictureResult picture={picture} {...rest} />;
}

const AGAIN = { move: 'Move in again', differ: 'New pictures', shop: 'Go again', meet: 'Meet someone else', lesson: 'Another lesson', play: 'Another place', drill: 'Again' } as const;

/** The buttons under it. A picture described can be told again; the others start on new ones. */
export function PictureEndButtons({ picture, onNew, onDone, ...rest }: { chat: Chat; picture: ChatPicture; feedback: SituationFeedback; onSame: () => void; onNew: () => void; onDone: () => void }) {
  if (!picture.game) return <PictureButtons picture={picture} onNew={onNew} onDone={onDone} {...rest} />;
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <FootButton variant="secondary" label={AGAIN[picture.game]} style={{ flex: 1 }} onPress={onNew} />
      <FootButton label="Done" style={{ flex: 1 }} onPress={onDone} />
    </View>
  );
}
