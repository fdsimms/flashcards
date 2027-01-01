import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import type { SituationFeedback } from '../../reader/api';
import { pastConversation } from '../../reader/pastConversations';
import { savePastConversation } from '../../reader/pastConversationsStorage';
import { knownAfter } from '../../reader/picture/regulars';
import { saveRegular } from '../../reader/regularsStorage';
import { isScene, pastOf } from '../../reader/sceneHistory';
import { saveSceneDone } from '../../reader/sceneHistoryStorage';
import type { Chat } from '../../reader/situations';

/**
 * A conversation's feedback came: it's kept whole, to open again from Past conversations
 * (src/reader/pastConversations.ts), a scene as done, to do again (src/reader/sceneHistory.ts), and somebody at the
 * bar as known, to meet again (src/reader/picture/regulars.ts). A failed save says so.
 */
export async function keepConversation(chat: Chat, feedback: SituationFeedback, handsFree: boolean): Promise<void> {
  const now = Date.now();
  const past = isScene(chat) ? pastOf(chat, feedback, now) : null;
  const known = chat.picture?.game === 'meet' ? knownAfter(chat, chat.picture, now) : undefined;
  const saves = await Promise.allSettled([
    savePastConversation(pastConversation(chat, feedback, handsFree, now)),
    past ? saveSceneDone(past) : undefined,
    known ? saveRegular(known) : undefined,
  ]);
  const failed = saves.find((s) => s.status === 'rejected');
  if (failed) Alert.alert("Couldn't save this conversation", failureText(failed.reason, { next: 'Your feedback is still here.' }));
}
