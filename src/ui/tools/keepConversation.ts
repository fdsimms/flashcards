import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import type { SituationFeedback } from '../../reader/api';
import { wholeChat } from '../../reader/carryOn';
import { pastConversation } from '../../reader/pastConversations';
import { withGone } from '../../reader/conversationCopies';
import { changeCopies } from '../../reader/conversationCopiesStorage';
import { removePastConversation, savePastConversation, savePastFeedback, savePastPicture, savePastWanted } from '../../reader/pastConversationsStorage';
import { knownAfter } from '../../reader/picture/regulars';
import type { ChatPicture } from '../../reader/picture/games';
import { savePlayRight } from '../../reader/playRecordStorage';
import { saveRegular } from '../../reader/regularsStorage';
import { isScene, pastOf } from '../../reader/sceneHistory';
import { saveSceneDone, saveSceneRight } from '../../reader/sceneHistoryStorage';
import type { Chat } from '../../reader/situations';
import { sendCopiesNow } from './ConversationCopies';

// One save at a time: each reads its file before it writes it.
let saving: Promise<unknown> = Promise.resolve();
const inTurn = (save: () => Promise<void>): Promise<void> => {
  const mine = saving.then(save);
  saving = mine.catch(() => undefined);
  return mine;
};

/**
 * A conversation's feedback came, at `now`: it's kept whole, to open again from Past conversations
 * (src/reader/pastConversations.ts), a scene as done, to do again (src/reader/sceneHistory.ts), and somebody at the
 * bar as known, to meet again (src/reader/picture/regulars.ts). One carried on after feedback partway (src/reader/carryOn.ts) is
 * kept as the one conversation it is, with all its feedback (`feedback`), in place of how it was then, in the server's copies too
 * (src/reader/conversationCopies.ts). A failed save says so.
 */
export const keepConversation = (said: Chat, feedback: SituationFeedback, handsFree: boolean, now: number): Promise<void> => inTurn(async () => {
  const chat = wholeChat(said);
  const past = isScene(chat) ? pastOf(chat, feedback, now) : null;
  const known = chat.picture?.game === 'meet' ? knownAfter(chat, chat.picture, now) : undefined;
  const instead = said.soFar?.at;
  if (instead !== undefined) await copyGone(String(instead)).catch(() => undefined);
  const saves = await Promise.allSettled([
    savePastConversation(pastConversation(chat, feedback, handsFree, now), instead),
    past ? saveSceneDone(past) : undefined,
    known ? saveRegular(known) : undefined,
  ]);
  const failed = saves.find((s) => s.status === 'rejected');
  if (failed) Alert.alert("Couldn't save this conversation", failureText(failed.reason, { next: 'Your feedback is still here.' }));
  sendCopiesNow();
});

/** Has the server's copy of a conversation deleted. Noted before the phone's own goes: one that turns out to be still here is only sent again. */
const copyGone = (id: string): Promise<void> => changeCopies((c) => withGone(c, id));

/** Deletes one of Past conversations, and the server's copy of it. What it corrected and who was met in it stay. Throws when it can't be. */
export const dropConversation = (id: string): Promise<void> => inTurn(async () => {
  await copyGone(id);
  await removePastConversation(id);
  sendCopiesNow();
});

/** A line of the feedback that came at `at` was said to be no mistake, or that was undone: it's kept with its conversation and its scene. */
export const keepFeedback = (at: number, feedback: SituationFeedback): Promise<void> => inTurn(async () => {
  const saves = await Promise.allSettled([savePastFeedback(at, feedback), saveSceneRight(at, feedback), savePlayRight(at, feedback)]);
  const failed = saves.find((s) => s.status === 'rejected');
  if (failed) Alert.alert("Couldn't save this change to the conversation", failureText(failed.reason, { next: 'Try again.' }));
  sendCopiesNow();
});

/** What got done in the role-play from `at` was put right. */
export const keepPicture = (at: number, picture: ChatPicture): Promise<void> => inTurn(async () => {
  try {
    await savePastPicture(at, picture);
    sendCopiesNow();
  } catch (e) {
    Alert.alert("Couldn't save this change to the conversation", failureText(e, { next: 'Try again.' }));
  }
});

/** A word the learner says they were missing in the conversation from `at` (Ask about this line), to try to say in the next one. It's in the deck's queue either way, so a failed save says nothing. */
export const keepWanted = (at: number, word: { word: string; english: string }): Promise<void> => inTurn(() => savePastWanted(at, word).catch(() => undefined));
