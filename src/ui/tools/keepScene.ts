import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import type { SituationFeedback } from '../../reader/api';
import { isScene, pastOf } from '../../reader/sceneHistory';
import { saveSceneDone } from '../../reader/sceneHistoryStorage';
import type { Chat } from '../../reader/situations';

/** A scene's feedback came: it's kept as done, to do again (src/reader/sceneHistory.ts). A failed save says so. */
export async function keepScene(chat: Chat, feedback: SituationFeedback): Promise<void> {
  const past = isScene(chat) ? pastOf(chat, feedback, Date.now()) : null;
  if (!past) return;
  try {
    await saveSceneDone(past);
  } catch (e) {
    Alert.alert("Couldn't save this scene to do again", failureText(e, { next: 'Your feedback is still here.' }));
  }
}
