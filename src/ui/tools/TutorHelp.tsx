import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useRef, useState } from 'react';
import type { CountWord } from '../../reader/picture/counted';
import { helpOffered, standingOf, tapSays, type Tap } from '../../reader/picture/lesson';
import { drillHelp } from '../../reader/picture/drill';
import { playHelp } from '../../reader/picture/play';
import type { Chat } from '../../reader/situations';
import { haptic } from '../haptics';
import { TextButton } from '../kit';
import { useParticle } from '../useParticle';
import type { useHandsFree } from './useHandsFree';

/**
 * What a lesson's learner can do besides talk (src/reader/picture/lesson.ts): the button over the microphone, which says for them that they
 * don't know a word or want a hint, or puts the words back on the pad, and Why? on the pad. `say` sends a line. Going over a
 * role-play (play.ts) and a drill (drill.ts) have the same button for their hints. Nothing is offered in any other conversation.
 */
export function useTutorHelp({ chat, hands, hush, say }: { chat: Chat; hands: ReturnType<typeof useHandsFree>; hush: () => void; say: (text: string, tap: Tap) => void }) {
  const particle = useParticle();
  const t = chat.picture?.game === 'lesson' ? chat.picture : null;
  // The words are on the pad until the next line, which is then said with help.
  const [peekedAt, setPeekedAt] = useState(-1);
  const peeked = !!t && peekedAt === chat.lines.length;
  const play = chat.picture?.game === 'play' ? chat.picture : null;
  const offered = chat.done || !chat.lines.length ? null : t ? helpOffered(standingOf(chat, t), t) : play ? playHelp(chat, play) : chat.picture?.game === 'drill' ? drillHelp(chat) : null;
  const help = peeked && offered?.tap === 'peek' ? null : offered;
  // Hands-free waits while the explanation is open, and listens again once it's closed.
  const resume = useRef<(() => void) | null>(null);
  useFocusEffect(useCallback(() => { const go = resume.current; resume.current = null; go?.(); }, []));
  const press = () => {
    if (!help) return;
    if (help.tap === 'peek') { haptic.select(); setPeekedAt(chat.lines.length); return; }
    hush();
    // An open microphone closes: this is the learner's line.
    hands.handOver();
    say(tapSays(help.tap, particle), help.tap);
  };
  const why = (word: CountWord) => {
    haptic.tap();
    hush();
    if (['theirs', 'listening'].includes(hands.state.step)) { resume.current = hands.resume; hands.pause(); }
    router.push({ pathname: '/lesson-why', params: { word } });
  };
  return { help, peeked, looked: peeked ? ('peek' as const) : undefined, press, why };
}
export type TutorHelp = ReturnType<typeof useTutorHelp>;

export function TutorHelpButton({ help: { help, press } }: { help: TutorHelp }) {
  return help ? <TextButton label={help.label} onPress={press} style={{ alignSelf: 'center' }} /> : null;
}
