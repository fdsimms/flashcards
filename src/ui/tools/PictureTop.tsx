import React from 'react';
import type { ChatPicture } from '../../reader/picture/games';
import type { Chat } from '../../reader/situations';
import { BarTalk } from './BarTalk';
import { DrillTalk } from './DrillTalk';
import { DifferenceTalk } from './DifferenceTalk';
import type { CountWord } from '../../reader/picture/counted';
import { MovingTalk } from './MovingTalk';
import { PictureTalk } from './PictureTalk';
import { StallTalk } from './StallTalk';
import { TutorTalk } from './TutorTalk';
import type { TutorHelp } from './TutorHelp';
import { PlayTalk } from './PlayTalk';
import type { Pointing } from './usePointing';
import type { PlaySound } from '../useSoundingButton';

/** What stays over the lines of a conversation with a picture, by which game it is. */
export function PictureTop({ picture, note, tutor, away, onWord, ...rest }: { chat: Chat; picture: ChatPicture; keyboard: number; pointing: Pointing; busy: boolean; note: string | null; tutor: TutorHelp; /** In a role-play: the place is showing, rather than the tutor's table. */ away: boolean; /** Says one of the words on the pad. */ onWord: (word: CountWord) => ReturnType<PlaySound> }) {
  if (picture.game === 'move') return <MovingTalk day={picture} {...rest} />;
  if (picture.game === 'meet') return <BarTalk meeting={picture} {...rest} />;
  if (picture.game === 'shop') return <StallTalk shop={picture} {...rest} />;
  if (picture.game === 'lesson') return <TutorTalk tutoring={picture} tutor={tutor} onWord={onWord} {...rest} />;
  if (picture.game === 'play') return <PlayTalk chat={rest.chat} play={picture} away={away} keyboard={rest.keyboard} />;
  if (picture.game === 'drill') return <DrillTalk chat={rest.chat} drill={picture} keyboard={rest.keyboard} />;
  if (picture.game === 'differ') return <DifferenceTalk pictures={picture} note={note} {...rest} />;
  return <PictureTalk picture={picture} {...rest} />;
}
