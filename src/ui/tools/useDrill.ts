import { useEffect, useRef } from 'react';
import { wantsMore, withMore } from '../../reader/picture/drill';
import type { Chat } from '../../reader/situations';
import { answersHad, MORE, readRounds } from '../../tools/drillSubjects';
import type { Api } from './SituationsTalk';

/**
 * More rounds for a drill that goes on until the learner stops (src/reader/picture/drill.ts), which Claude writes while there are still some
 * left. When they can't be written, it's tried again after the next line, and until they come the earlier ones are asked again. `now` is the chat
 * as it is when they come.
 */
export function useDrill({ chat, now, api, onChat, over }: { chat: Chat; now: () => Chat; api: Api; onChat: (chat: Chat) => void; /** How it went is showing. */ over: boolean }): void {
  const drill = chat.picture?.game === 'drill' ? chat.picture : null;
  const asking = useRef(false), live = useRef(true), put = useRef({ now, onChat });
  put.current = { now, onChat };
  useEffect(() => { live.current = true; return () => { live.current = false; }; }, []);
  useEffect(() => {
    if (!drill || over || asking.current || !wantsMore(chat, drill)) return;
    asking.current = true;
    const each = Math.max(1, Math.floor(MORE / 2 / drill.uses.length));
    void api.situationDrill({ language: chat.language, uses: drill.uses, each, mixed: MORE - each * drill.uses.length > 0 ? MORE - each * drill.uses.length : 1, avoid: answersHad(drill) }).then((out) => {
      const is = put.current.now();
      if (live.current && is.picture?.game === 'drill') put.current.onChat({ ...is, picture: withMore(is.picture, readRounds(out, drill)) });
    }, () => undefined).finally(() => { asking.current = false; });
  }, [chat.lines.length]); // eslint-disable-line react-hooks/exhaustive-deps
}
