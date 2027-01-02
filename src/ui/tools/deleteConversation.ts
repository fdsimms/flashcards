import { Alert } from 'react-native';
import { failureText } from '../../core/failure';
import { hasCopy } from '../../reader/conversationCopies';
import { loadCopies } from '../../reader/conversationCopiesStorage';
import { lineCorrected } from '../../reader/notMistake';
import type { PastConversation } from '../../reader/pastConversations';
import { titleOf } from '../../reader/situations';
import { dropConversation } from './keepConversation';

/** Asks before deleting one of Past conversations, and deletes it, with the server's copy where there's one. */
export async function askToDelete(p: PastConversation, onDeleted: () => void): Promise<void> {
  const copied = hasCopy(await loadCopies(), p, Date.now());
  const stays = p.feedback.lines.some(lineCorrected) ? ' Its corrections stay on the Mistakes page.' : '';
  Alert.alert('Delete this conversation?', `"${titleOf(p.chat)}" will be deleted from this iPhone${copied ? ' and your server' : ''}. This can't be undone.${stays}`, [
    { text: 'Cancel', style: 'cancel' },
    {
      text: 'Delete',
      style: 'destructive',
      onPress: () => void dropConversation(p.id).then(onDeleted, (e) => Alert.alert("Couldn't delete this conversation", failureText(e, { next: 'Try again.' }))),
    },
  ]);
}
