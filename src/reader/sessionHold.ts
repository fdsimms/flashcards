/**
 * Who has the audio session. expo-audio's mode is one for the whole app, and any sound can set it: while
 * something is listened to (an episode on the tab bar, a text, a lesson), a card's or a word's sound must
 * ask for that listener's mode, not the idle one, or playing stops when the screen locks
 * (`idleMode`, src/ui/listeningAudio.ts).
 */
export function createSessionHold<Mode>() {
  let held: (() => Mode) | null = null;
  return {
    /** A function, so a lesson's microphone setting is read as it is when the mode is asked for. */
    hold: (mode: () => Mode) => { held = mode; },
    release: () => { held = null; },
    mode: (idle: () => Mode): Mode => (held ?? idle)(),
  };
}
