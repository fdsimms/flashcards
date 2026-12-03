/**
 * Review's volume warning: when a card is about to play on its own through the iPhone's speaker with
 * the volume above the level chosen in Settings, Voices, Review says so in a strip and holds the card's
 * sound until the volume is turned down or the strip is closed (src/ui/VolumeStrip.tsx). It closes itself after
 * `STRIP_SHOWN_MS`, and doesn't show at all once the person has moved the volume since Review opened. Franki can't
 * set the system volume, only read it, and can't tell whether the phone is on silent.
 *
 * Pure, so it's tested; src/ui/soundPrefs.ts keeps the level and src/ui/useOutputVolume.ts reads the volume.
 */

/** The level warned above, a share of full volume, or null for no warning. */
export type WarnAbove = number | null;

/** Half, the owner's choice (1 December 2026). */
export const DEFAULT_WARN_ABOVE: WarnAbove = 0.5;

export const WARN_ABOVE_CHOICES: readonly { value: WarnAbove; label: string; accessibilityLabel: string }[] = [
  { value: null, label: 'Off', accessibilityLabel: 'No volume warning' },
  { value: 0.25, label: '25%', accessibilityLabel: 'Warn above 25%' },
  { value: 0.5, label: '50%', accessibilityLabel: 'Warn above 50%' },
  { value: 0.75, label: '75%', accessibilityLabel: 'Warn above 75%' },
];

/** iOS moves the volume in sixteenths; this keeps one sitting exactly on a level from counting as above it. */
const SAME_LEVEL = 1e-3;

/**
 * Whether the volume is too loud for cards to play on their own: a level is set, the volume and route
 * can be read (an older build can't), sound would come from the iPhone's speaker (not headphones or a
 * Bluetooth speaker), the volume is above the level, and the warning hasn't been closed this session.
 */
export function tooLoud(input: { warnAbove: WarnAbove; output: { volume: number; speaker: boolean } | null; closed: boolean }): boolean {
  const { warnAbove, output, closed } = input;
  if (warnAbove === null || !output || closed || !output.speaker) return false;
  return output.volume > warnAbove + SAME_LEVEL;
}

/** How long the strip stays up before it closes itself, like closing it by hand. */
export const STRIP_SHOWN_MS = 8000;

/** Whether the volume moved between two readings, which means the person set it (Franki never does). */
export function volumeMoved(before: number, after: number): boolean {
  return Math.abs(after - before) > SAME_LEVEL;
}

/** The strip's words: "Volume is at 81%". */
export function volumeText(volume: number): string {
  return `Volume is at ${Math.round(volume * 100)}%`;
}

/** What the saved level reads as; anything unreadable is the default. */
export function parseWarnAbove(saved: unknown): WarnAbove {
  if (saved === null) return null;
  return WARN_ABOVE_CHOICES.some((c) => c.value === saved) ? (saved as WarnAbove) : DEFAULT_WARN_ABOVE;
}
