import type { Language, SituationFeedback } from '../../reader/api';
import type { ChatPicture, Game } from '../../reader/picture/games';
import { makeStall } from '../../reader/picture/selling';
import { isStall } from '../../reader/picture/stalls';
import type { ThingId } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { pictureFor, pictureList, recordPicture } from '../../tools/pictureMarks';
import { knownThings } from '../../tools/pictureWords';
import { loadToolMarks, saveToolMarks, toolMarks } from '../../tools/storage';
import type { ToolScreenProps } from './index';

/** A picture for a game, most of it things whose words are known, with what was missed in the last ones. A deck that can't be read only means it's made without knowing which. A stall is what it is, but for its prices. */
export async function newPicture(repo: ToolScreenProps['repo'], language: Language, game: Game): Promise<ChatPicture> {
  if (isStall(game)) return makeStall(game, language);
  const known = await Promise.all([repo.listNotes(), repo.listCards()]).then(([notes, cards]) => knownThings(language, notes, cards), () => new Set<ThingId>());
  await loadToolMarks();
  return pictureFor(game, known, toolMarks()[pictureList(language)], Date.now());
}

/** A picture's conversation is finished: what was missed is kept for the next pictures. */
export function keepMissed(chat: Chat, feedback: Pick<SituationFeedback, 'called'>): void {
  const called = (feedback.called ?? []).map((w) => w.thing);
  void loadToolMarks().then(() => saveToolMarks(recordPicture(toolMarks(), chat, Date.now(), called)));
}
