import type { AudioPlayer } from 'expo-audio';

/**
 * Moves the player to exactly `seconds`. `seekTo` alone lets iOS start anywhere near it that's easier to reach
 * (expo-audio passes AVPlayer an unlimited tolerance when given none), so a line played from its start could begin
 * in the middle of a word.
 */
export const seekExactly = (player: AudioPlayer, seconds: number): Promise<void> => player.seekTo(seconds, 0, 0);
