import type { AudioSource } from 'expo-audio';

/**
 * The word tone help sheet's words (`TONE_HELP_PAIRS`, src/tools/norwegian/hearing.ts), said by native speakers and
 * shipped in the app, so they play with no connection: Wikimedia Commons' No-lenger.ogg and No-lenge.ogg (Husglede,
 * public domain) and Nb-kiosken.ogg and Nb-kiosker.ogg (Supevan, CC BY-SA 4.0), trimmed and leveled the way the
 * server prepares a native recording (server/speech, loudness.py).
 */
export const NORWEGIAN_TONE_CLIPS: Record<string, AudioSource> = {
  lenger: require('../../assets/sounds/norwegian-tones/lenger.mp3'),
  lenge: require('../../assets/sounds/norwegian-tones/lenge.mp3'),
  kiosken: require('../../assets/sounds/norwegian-tones/kiosken.mp3'),
  kiosker: require('../../assets/sounds/norwegian-tones/kiosker.mp3'),
};

/** Who recorded them: the second pair's license asks for the name, the license and that they were changed. */
export const NORWEGIAN_TONE_CREDITS = [
  'lenger and lenge: recorded by Husglede, public domain, from Wikimedia Commons.',
  'kiosken and kiosker: recorded by Supevan, CC BY-SA 4.0, from Wikimedia Commons, trimmed and made louder.',
];
