import { useState } from 'react';
import { friendRoles } from '../../reader/justTalk';
import { claim, differencesIn, foundBy } from '../../reader/picture/differing';
import { asWorn, isThing, isWorn, type ThingId, type WornId } from '../../reader/picture/things';
import type { Chat } from '../../reader/situations';
import { haptic } from '../haptics';
import type { Pointing } from './usePointing';

/**
 * Spot the difference: saying that the thing picked is different in the friend's picture. Finding the last one ends the
 * conversation, here and not by a line of the friend's, who isn't told what the learner's picture shows. `differs` is there
 * only in that game, while a thing not found yet is picked.
 */
export function useSpotting({ chat, onChat, pointing }: { chat: Chat; onChat: (chat: Chat) => void; pointing: Pointing }): { note: string | null; foundAll: boolean; differs?: () => void } {
  const [said, setSaid] = useState<{ note: string; thing: ThingId | WornId; at: number } | null>(null);
  const { picture } = chat;
  if (picture?.game !== 'differ') return { note: null, foundAll: false };
  const { thing } = pointing;
  const found = foundBy(chat, picture);
  // It's about the thing picked then, as things stood then: another picked or a new line takes it away.
  const note = said && said.at === chat.lines.length && (!thing || thing === said.thing) ? said.note : null;
  const foundAll = found.length === differencesIn(picture).length;
  if ((!isThing(thing) && !isWorn(thing)) || chat.done || found.includes(asWorn(thing)?.who ?? (thing as ThingId))) return { note, foundAll };
  return {
    note,
    foundAll,
    differs: () => {
      const got = claim(chat, picture, thing, friendRoles(chat.language).name);
      if ('note' in got) {
        haptic.warning();
        // Still picked while there's something to ask about it.
        if (!got.ask) pointing.clear();
        setSaid({ note: got.note, thing, at: chat.lines.length });
        return;
      }
      haptic.success();
      pointing.clear();
      const next = { ...picture, found: got.found };
      onChat({ ...chat, picture: next, done: got.found.length === differencesIn(next).length });
    },
  };
}
