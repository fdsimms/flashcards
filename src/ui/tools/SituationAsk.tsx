import React, { useMemo, useRef, useState } from 'react';
import type { SituationFeedback } from '../../reader/api';
import { conversationPhrase, saidPhrase, type SaidKept } from '../../reader/phraseSource';
import type { Chat } from '../../reader/situations';
import { PhraseHostProvider, type PhraseHost } from '../AskSentence';
import { useMiningFor } from '../useMiningFor';
import type { Api } from './SituationsTalk';

/**
 * Lets a phrase in How it went's sentences be picked and asked about (AskSentence.tsx), with the whole conversation
 * sent along so "is this what I was trying to say?" can be answered. The server keeps none of it: what was asked
 * stays while this is open. `onWanted`: a word they were missing was added from there. `children` is told whether a phrase is being dragged, when its scrolling has to stop.
 */
export function SituationAsk({ api, chat, feedback, onWanted, children }: { api: Api; chat: Chat; feedback: SituationFeedback; onWanted: NonNullable<PhraseHost['onWanted']>; children: (dragging: boolean) => React.ReactNode }) {
  const [dragging, setDragging] = useState(false);
  const kept = useRef<SaidKept>(new Map());
  const mining = useMiningFor()(chat.language);
  const wanted = useRef(onWanted);
  wanted.current = onWanted;
  const host = useMemo<PhraseHost>(() => ({
    source: (said, phrase) => conversationPhrase(api, saidPhrase(chat, feedback, said, phrase), kept.current),
    mining,
    onWanted: (word) => wanted.current(word),
    onDragging: setDragging,
  }), [api, chat, feedback, mining]);
  return <PhraseHostProvider value={host}>{children(dragging)}</PhraseHostProvider>;
}
