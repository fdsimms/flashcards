import React, { useState } from 'react';
import { grammarForClaude, type AskTurn } from '../../core/askCard';
import type { Api, Language } from '../../reader/api';
import { AskCardSheet } from '../AskCardSheet';
import { haptic } from '../haptics';
import { Button } from '../kit';

/** Asks Claude about the page being read, in the sheet a grammar card's lesson uses. The chat is kept while the page is open. */
export function AskAboutPage({ api, page }: { api: Api; page: { language: Language; name: string; explanation: string; example?: string } }) {
  const [open, setOpen] = useState(false);
  const [turns, setTurns] = useState<AskTurn[]>([]);
  const card = grammarForClaude("This is a page of the app's grammar book; the back is its text.", page);
  return (
    <>
      <Button label="Ask Claude about this" variant="secondary" onPress={() => { haptic.tap(); setOpen(true); }} />
      {open ? <AskCardSheet card={card} savedTurns={turns} onTurns={setTurns} ask={(asked) => api.askCard(card, asked)} onClose={() => setOpen(false)} /> : null}
    </>
  );
}
