import type { Language } from '../../reader/api';
import { makePicture, type ChatPicture } from '../../reader/picture/picture';
import type { ThingId } from '../../reader/picture/things';
import { knownThings } from '../../tools/pictureWords';
import type { ToolScreenProps } from './index';

/** A picture to describe, most of it things whose words are known. A deck that can't be read only means it's made without knowing which. */
export async function newPicture(repo: ToolScreenProps['repo'], language: Language): Promise<ChatPicture> {
  const known = await Promise.all([repo.listNotes(), repo.listCards()]).then(([notes, cards]) => knownThings(language, notes, cards), () => new Set<ThingId>());
  return { things: makePicture(known) };
}
