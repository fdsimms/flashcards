import { useEffect, useRef, useState } from 'react';
import { withDrawn, type RolePlay } from '../../reader/picture/play';
import type { Chat } from '../../reader/situations';
import type { Api } from './SituationsTalk';

/**
 * Where a role-play with the tutor is (src/reader/picture/play.ts), for the screen it's talked on, and the drawings its place still needs, which
 * Claude makes while the learner reads what there is to do: one that can't be made is left out of the picture. `now` is the chat as it is when
 * they come. `play` is null in any other conversation.
 */
export function usePlay({ chat, now, api, onChat, over }: { chat: Chat; now: () => Chat; api: Api; onChat: (chat: Chat) => void; /** How it went is showing. */ over: boolean }) {
  const play = chat.picture?.game === 'play' ? chat.picture : null;
  // On the way back to her table, while the feedback that there is to go over is asked for.
  const [leaving, setLeaving] = useState(false);
  const put = useRef({ now, onChat });
  put.current = { now, onChat };
  useEffect(() => {
    const wanted = play?.toDraw ?? [];
    if (over || !wanted.length) return undefined;
    let live = true;
    // Ones that didn't come are asked for again when the conversation is gone back to.
    void api.situationDrawings(chat.language, wanted).then((drawn) => {
      const is = put.current.now();
      if (live && is.picture?.game === 'play') put.current.onChat({ ...is, picture: withDrawn(is.picture, drawn, wanted.map((w) => w.name)) });
    }, () => undefined);
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const there = !!play?.there && !play.back;
  return { play, /** Before they go. */ before: !!play && !play.there, /** In the place, where what's said is what there is to go over. */ there, /** The place is what's showing. */ away: there && !leaving, leaving, setLeaving };
}
export const wentThere = (play: RolePlay): RolePlay => ({ ...play, there: true });
