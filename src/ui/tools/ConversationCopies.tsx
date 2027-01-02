import { useEffect, useRef } from 'react';
import { sendCopies } from '../../reader/conversationCopies';
import { changeCopies, loadCopies } from '../../reader/conversationCopiesStorage';
import { loadPastConversations } from '../../reader/pastConversationsStorage';
import { prefs } from '../../reader/storage';
import { useApp } from '../AppContext';
import { connection, useBackOnline } from '../connection';
import { loadParticle } from '../speakerPref';

/** Has the mounted ConversationCopies look again now: a conversation was just kept, changed or deleted, or the setting was. */
let kick: () => void = () => {};
export const sendCopiesNow = () => kick();

/**
 * Keeps the server's copies of Past conversations up to date (src/reader/conversationCopies.ts): at launch, whenever one
 * changes, and each time the connection comes back. Drawn once, under AppProvider, and draws nothing.
 */
export function ConversationCopies() {
  // Nobody is signed in to the server until its settings have been read, so the setting is the learner's by then.
  const server = useApp().reader.serverApi;
  const sending = useRef(false);
  // Something changed while a run was going, which it may have passed already.
  const again = useRef(false);
  const latest = useRef(async () => {});
  latest.current = async () => {
    if (sending.current) { again.current = true; return; }
    if (!server || connection.cantReachHome()) return;
    sending.current = true;
    try {
      await sendCopies({ api: server, load: loadCopies, change: changeCopies, conversations: loadPastConversations, on: () => prefs().conversationCopies, particle: await loadParticle(), now: Date.now() });
    } finally {
      sending.current = false;
      if (again.current) { again.current = false; void latest.current(); }
    }
  };
  useEffect(() => { kick = () => { void latest.current(); }; return () => { kick = () => {}; }; }, []);
  useEffect(() => { void latest.current(); }, [server]);
  useBackOnline(() => { void latest.current(); });
  return null;
}
