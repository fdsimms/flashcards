import React from 'react';
import type { ChatPicture } from '../../reader/picture/games';
import type { Chat } from '../../reader/situations';
import { BarTalk } from './BarTalk';
import { DifferenceTalk } from './DifferenceTalk';
import { MovingTalk } from './MovingTalk';
import { PictureTalk } from './PictureTalk';
import { StallTalk } from './StallTalk';
import type { Pointing } from './usePointing';

/** What stays over the lines of a conversation with a picture, by which game it is. */
export function PictureTop({ picture, note, ...rest }: { chat: Chat; picture: ChatPicture; keyboard: number; pointing: Pointing; busy: boolean; note: string | null }) {
  if (picture.game === 'move') return <MovingTalk day={picture} {...rest} />;
  if (picture.game === 'meet') return <BarTalk meeting={picture} {...rest} />;
  if (picture.game === 'shop') return <StallTalk shop={picture} {...rest} />;
  if (picture.game === 'differ') return <DifferenceTalk pictures={picture} note={note} {...rest} />;
  return <PictureTalk picture={picture} {...rest} />;
}
