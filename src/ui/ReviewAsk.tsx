import { useIsFocused } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { AppState, View } from 'react-native';
import { AUTOPLAY_WAIT_MS, sounding, whenQuiet } from '../core/sounding';
import { Button } from './kit';
import { TypeItButton } from './ReviewActive';
import { FOOTER_BUTTON_HEIGHT, LINE_HEIGHT } from './ReviewFooter';
import { ListeningNote } from './SpeakButton';
import { space, useTheme } from './theme';
import type { useSpokenAnswer } from './useSpokenAnswer';

type Spoken = ReturnType<typeof useSpokenAnswer>;

/**
 * "Answer before you see it" (Settings, Decks and cards; on unless turned off): on a card that shows the
 * English, saying or typing the word is the main button and Show answer is a quieter one beside it, since
 * recalling a word teaches more than reading it again. When what was said is in, the answer shows by itself
 * with the comparison and a rating outlined; the learner still taps the rating. In a file of its own so Review only places it.
 */

/**
 * The front's buttons, in one row as the answer's are (ReviewFooter.tsx): Type it as a keyboard, Show answer, then Say it
 * (Stop while it listens) where Good comes up. Where nothing can be said (`canSay`: Quiet mode, Answer by speaking off,
 * a language this iPhone can't hear), Type it is the main one, with the record-only microphone first on a card that has one.
 */
export function AskButtons({ spoken, canSay, recordMic, onType, onShow }: { spoken: Spoken; canSay: boolean; recordMic: React.ReactNode; onType: () => void; onShow: () => void }) {
  const c = useTheme();
  // As wide as its words, and the main button takes the rest. Both give way on a narrow phone or with larger text, where the words wrap.
  const quiet = { flexShrink: 1, minHeight: FOOTER_BUTTON_HEIGHT, paddingHorizontal: space.m, paddingVertical: space.xs };
  const main = { ...quiet, flexGrow: 1 };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      {canSay ? <TypeItButton small onPress={onType} /> : recordMic}
      <Button label="Show answer" variant="key" onPress={onShow} style={quiet} />
      {!canSay ? <Button label="Type it" variant="write" icon="keyboard" onPress={onType} style={main} />
        : spoken.listening ? <Button label="Stop" icon="stop.fill" variant="destructive" accessibilityLabel="Stop listening" onPress={spoken.stop} style={{ ...main, backgroundColor: c.dangerFill, borderColor: 'transparent' }} />
          : <Button label="Say it" variant="speak" icon="mic.fill" onPress={() => void spoken.start()} style={main} />}
    </View>
  );
}

/** That it's listening, or why it couldn't, in the Last answer line's place and at its height, so the word above doesn't move. */
export function AskLine({ spoken, language }: { spoken: Spoken; language: string }) {
  return <View style={{ minHeight: LINE_HEIGHT, justifyContent: 'center' }}><ListeningNote spoken={spoken} language={language} /></View>;
}

/**
 * "Start listening by itself": once per card shown (`showing`), when its front is ready to be answered (`ready`:
 * nothing over it, nothing typed yet) and the word before has finished sounding, or the microphone would hear it (one
 * still sounding after `AUTOPLAY_WAIT_MS` leaves it to a tap). Not again after a turn back to the front (`revealed` marks
 * the card as had). Going to another screen or leaving the app stops listening, however it was started.
 */
export function useListenByItself({ on, showing, ready, revealed, spoken }: { on: boolean; showing: string | undefined; ready: boolean; revealed: boolean; spoken: Spoken }) {
  const had = useRef<string | undefined>(undefined);
  const latest = useRef(spoken);
  latest.current = spoken;
  const focused = useIsFocused();
  useEffect(() => { if (revealed) had.current = showing; }, [revealed, showing]);
  useEffect(() => {
    if (!on || !showing || !ready || !focused || had.current === showing) return undefined;
    let live = true;
    void whenQuiet(sounding, AUTOPLAY_WAIT_MS).then((quiet) => {
      if (!live || AppState.currentState !== 'active') return;
      had.current = showing;
      if (quiet) void latest.current.start();
    });
    return () => { live = false; };
  }, [on, showing, ready, focused]);
  useEffect(() => { if (!focused) latest.current.cancel(); }, [focused]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => { if (s === 'background') latest.current.cancel(); });
    return () => sub.remove();
  }, []);
}
