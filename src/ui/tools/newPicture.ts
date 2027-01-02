import type { Language, SituationFeedback } from '../../reader/api';
import { saveDrill } from '../../reader/drillMarksStorage';
import { loadLessonMarks, saveLesson } from '../../reader/lessonMarksStorage';
import type { ChatPicture, Game } from '../../reader/picture/games';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { makeLesson } from '../../reader/picture/lesson';
import { NO_WORDS } from '../../reader/picture/menu';
import { comeBack, type Regular } from '../../reader/picture/regulars';
import { makeStall } from '../../reader/picture/selling';
import { isStall } from '../../reader/picture/stalls';
import { makeStranger, type Meeting } from '../../reader/picture/strangers';
import { loadRegulars } from '../../reader/regularsStorage';
import type { Placed } from '../../reader/picture/picture';
import type { KnownWord } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { pictureFor, pictureList, recordPicture } from '../../tools/pictureMarks';
import { deckWords, knownThings } from '../../tools/pictureWords';
import { loadToolMarks, saveToolMarks, toolMarks } from '../../tools/storage';
import type { ToolScreenProps } from './index';

/** The games whose picture is made on the phone. */
export type MadeHere = Exclude<Game, 'play' | 'drill'>;

/** How many of the last pictures a new one is kept from being like. */
const PICTURES = 6;
/** What was in them, the newest first. One in another language counts as well: it's the same learner looking. */
const picturesBefore = async (): Promise<Placed[][]> => (await loadPastConversations()).flatMap(({ chat: { picture: p } }) => (!p || p.game === 'shop' || p.game === 'meet' || p.game === 'lesson' || p.game === 'play' || p.game === 'drill' ? [] : [p.game === 'move' ? [...p.things, ...p.carried] : p.things])).slice(0, PICTURES);
/** How many of the people met last aren't met again. */
const LATELY = 4;
/** Who somebody new at the bar mustn't be taken for: the ones who come back first, then who was met lately, newest first. */
const metBefore = async (language: Language): Promise<Meeting[]> => [
  ...(await loadRegulars()).flatMap(({ who }) => (who.language === language ? [who] : [])),
  ...(await loadPastConversations()).flatMap(({ chat: { picture } }) => (picture?.game === 'meet' && picture.language === language ? [picture] : [])).slice(0, LATELY),
];

/** A picture for a game, most of it things whose words are known, with what was missed in the last ones. A deck that can't be read only means it's made without knowing which. A stall is what it is, but for its prices. Claude writes the place of a role-play (PlayStart.tsx) and a drill's rounds (DrillStart.tsx). `again`: who is at the bar again. */
export async function newPicture(repo: ToolScreenProps['repo'], language: Language, game: MadeHere, again?: Regular): Promise<ChatPicture> {
  if (isStall(game)) return makeStall(game, language);
  const deck = Promise.all([repo.listNotes(), repo.listCards()]);
  if (game === 'meet') {
    const words = await deck.then(([notes, cards]) => deckWords(language, notes, cards), () => NO_WORDS);
    return again ? comeBack(again, words) : makeStranger(language, words, await metBefore(language));
  }
  if (game === 'lesson') return makeLesson(await loadLessonMarks(), (await deck.then(([notes, cards]) => deckWords(language, notes, cards), () => NO_WORDS)).known);
  const known = await deck.then(([notes, cards]) => knownThings(language, notes, cards), () => new Set<KnownWord>());
  await loadToolMarks();
  return pictureFor(game, known, toolMarks()[pictureList(language)], Date.now(), await picturesBefore());
}

/** A picture's conversation is finished: what was missed is kept for the next pictures. */
export function keepMissed(chat: Chat, feedback: Pick<SituationFeedback, 'called'>): void {
  // A lesson keeps how each of its words went, and nothing about the pictures.
  if (chat.picture?.game === 'lesson') { void saveLesson(chat, chat.picture).catch(() => undefined); return; }
  if (chat.picture?.game === 'drill') { void saveDrill(chat, chat.picture).catch(() => undefined); return; }
  // So does a role-play, in its own record (playRecordStorage.ts).
  if (chat.picture?.game === 'play') return;
  const called = (feedback.called ?? []).map((w) => w.thing);
  void loadToolMarks().then(() => saveToolMarks(recordPicture(toolMarks(), chat, Date.now(), called)));
}
