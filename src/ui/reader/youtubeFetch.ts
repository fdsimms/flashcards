import { guardedFetch } from '../connection';

let youtube: typeof fetch | undefined;

/** The phone's connection-guarded fetch for YouTube (youtubeCaptions.ts, youtubePlaylist.ts, youtubeChannel.ts), made once. */
export const youtubeFetch = (): typeof fetch => (youtube ??= guardedFetch('https://www.youtube.com'));
