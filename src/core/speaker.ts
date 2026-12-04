/**
 * Settings, Speaking's "Speaking about yourself": which forms the learner uses when they talk about
 * themselves, in every language whose "I" changes with the speaker (Polish byłem or byłam, Spanish
 * cansado or cansada, Thai's polite ครับ or ค่ะ). `null` until chosen. Kept in the Anki collection
 * (src/anki/speaker.ts) so a sync carries it and the MCP reads the same value.
 */
export type Speaker = 'masculine' | 'feminine';

export const SPEAKERS: readonly { value: Speaker; label: string }[] = [
  { value: 'masculine', label: 'Masculine forms' },
  { value: 'feminine', label: 'Feminine forms' },
];

/** The choice as kept, or null for anything else (not chosen yet). */
export function parseSpeaker(raw: unknown): Speaker | null {
  return raw === 'masculine' || raw === 'feminine' ? raw : null;
}

/** Whether something written for one speaker (a sentence with `speaker`) is said by this one: anything not written for one is said by everyone, and something written for one is left out until a choice is made. */
export const saidBy = (item: { speaker?: Speaker }, speaker: Speaker | null): boolean => !item.speaker || item.speaker === speaker;
