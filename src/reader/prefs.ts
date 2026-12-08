// The reader's settings that last between launches: playback speed, whether words outside the
// deck are highlighted, whether names are shaded, which of the other marks the reader switched off (the key), whether a story with paragraphs is shown as paragraphs, which Thai letters it's drawn in (only read now, to carry a Loopless choice over to the Thai font; the font is chosen per language in `FontSettings`), how big the text is,
// whether the word being spoken is lit as a line plays (useSpokenWords), and whether the deck list's
// counts and the crams are sent to the server for dundundun (useCountsReport, useCramsReport), and whether the check after reading shows its questions' English, and whether a tapped word's meaning waits to be asked for (guessFirst) and, for a word in the deck, behind a multiple-choice question (quizKnown), and whether a new text opens with its words hidden until it's been heard through (listenFirst), and then twice (listenTwice), and how many times a finished text is offered to hear again (listenAgain), and which languages offer the Slow speed (slowLanguages: each one's slow recordings cost Azure a second recording, so a language the owner follows at normal speed leaves it off), and whether Situations' lines are spoken by Azure rather than the phone's voices (situationsAzure, off by default), and whether a few known words in a text are hidden behind a slot to type the form of (formQuiz, on by default; reader/formQuiz.ts), and whether Explain's notes are written in the language being read instead of English (explainInLanguage, off by default), and whether Thai IPA shows its tones as accent marks instead of tone letters (thaiToneMarks, off by default; reader/thaiTones.ts), and whether New topic offers to start a topic from a photo or screenshot, which sends the image to Claude through the server (topicImages, off by default; reader/topicImage.ts), and when the shelf's texts are downloaded for reading offline (offlineDownloads: on Wi-Fi only by default, on any connection, or not at all; reader/downloads.ts), and which end of a story's episode list comes first (episodeOrder: newest by default; reader/stories.ts), and whether listening shows a Live Activity on the lock screen and in the Dynamic Island (listeningActivity, on by default; reader/listeningActivity.ts), and whether YouTube videos can be added to watch with their subtitles, which has the phone ask YouTube for them and send them to the server (videos, off by default; reader/youtubeCaptions.ts, server/reader video.py), and whether podcast episodes with a transcript can be added to listen to the same way, which has the server ask Apple's directory and a show's feed (podcasts, off by default; server/reader podcast.py), and whether Read a photo offers Claude for a language the phone can't read in a photo, which sends the photo to the server and on to Anthropic (photosClaude, off by default; reader/photoText.ts), and which of the Listen tab's pages it opens on, the one picked last (listenPage, Lessons at first; reader/listenPages.ts). Pure, so it's tested; storage.ts keeps them in the Keychain.
import { TEXT_SIZES, THAI_FONTS, type TextSize, type ThaiFont } from './fonts';
import type { GlossLanguage, Language } from './api';
import { LANGUAGE_ORDER } from './languages';
import { HIDEABLE, type HideableMark } from './marks';
import { LISTEN_PAGES, type ListenPage } from './listenPages';
import { NORMAL_RATE, toRate } from './playbackRate';

/** How many times a finished text is offered to hear again: never, once (3 days on) or three times (1, 4 and 10 days). */
export type ListenAgain = 0 | 1 | 3;

/** When the shelf's texts are downloaded by themselves (Settings, Read & Listen, Download for offline). */
export type OfflineDownloads = 'wifi' | 'any' | 'off';
export const OFFLINE_DOWNLOADS: readonly OfflineDownloads[] = ['wifi', 'any', 'off'];
export const LISTEN_AGAIN: readonly ListenAgain[] = [0, 1, 3];

/** Which end of a story's episode list comes first: its newest season and episode, or its first. */
export type EpisodeOrder = 'newest' | 'oldest';
export const EPISODE_ORDERS: readonly EpisodeOrder[] = ['newest', 'oldest'];

export type Prefs = { rate: number; highlight: boolean; markNames: boolean; paragraphs: boolean; thaiFont: ThaiFont; textSize: TextSize; followWords: boolean; shareCounts: boolean; hiddenMarks: HideableMark[]; checkEnglish: boolean; guessFirst: boolean; quizKnown: boolean; listenFirst: boolean; listenTwice: boolean; listenAgain: ListenAgain; situationsAzure: boolean; formQuiz: boolean; slowLanguages: Language[]; explainInLanguage: boolean; thaiToneMarks: boolean; topicImages: boolean; offlineDownloads: OfflineDownloads; episodeOrder: EpisodeOrder; listeningActivity: boolean; videos: boolean; podcasts: boolean; photosClaude: boolean; listenPage: ListenPage; podcastRate: PodcastRate };

/** The languages that offer the Slow speed unless the owner says otherwise: not the ones the owner finds easy to follow at normal speed. */
const DEFAULT_SLOW: Language[] = LANGUAGE_ORDER.filter((l) => l !== 'es' && l !== 'fr');

// Sending counts is a network call nobody tapped for, so it's off until turned on (CLAUDE.md, Data flow).
export const DEFAULT_PREFS: Prefs = { rate: NORMAL_RATE, highlight: false, markNames: true, paragraphs: true, thaiFont: 'looped', textSize: 'default', followWords: true, shareCounts: false, hiddenMarks: [], checkEnglish: false, guessFirst: true, quizKnown: false, listenFirst: false, listenTwice: false, listenAgain: 1, situationsAzure: false, formQuiz: true, slowLanguages: DEFAULT_SLOW, explainInLanguage: false, thaiToneMarks: false, topicImages: false, offlineDownloads: 'wifi', episodeOrder: 'newest', listeningActivity: true, videos: false, podcasts: false, photosClaude: false, listenPage: 'lessons', podcastRate: 1 };

// Anything unreadable or out of range falls back to the default for that setting. A speed saved
// before the reader had only slow and normal becomes slow when it was under 1 (toRate).
export function parsePrefs(raw: string | null): Prefs {
  let saved: Partial<Record<keyof Prefs, unknown>> = {};
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : {};
    if (parsed && typeof parsed === 'object') saved = parsed as typeof saved;
  } catch {
    // Not JSON: use the defaults.
  }
  return {
    rate: toRate(saved.rate),
    highlight: typeof saved.highlight === 'boolean' ? saved.highlight : DEFAULT_PREFS.highlight,
    markNames: typeof saved.markNames === 'boolean' ? saved.markNames : DEFAULT_PREFS.markNames,
    paragraphs: typeof saved.paragraphs === 'boolean' ? saved.paragraphs : DEFAULT_PREFS.paragraphs,
    thaiFont: THAI_FONTS.find((f) => f === saved.thaiFont) ?? DEFAULT_PREFS.thaiFont,
    textSize: TEXT_SIZES.find((s) => s === saved.textSize) ?? DEFAULT_PREFS.textSize,
    followWords: typeof saved.followWords === 'boolean' ? saved.followWords : DEFAULT_PREFS.followWords,
    shareCounts: typeof saved.shareCounts === 'boolean' ? saved.shareCounts : DEFAULT_PREFS.shareCounts,
    hiddenMarks: Array.isArray(saved.hiddenMarks) ? HIDEABLE.filter((m) => (saved.hiddenMarks as unknown[]).includes(m)) : DEFAULT_PREFS.hiddenMarks,
    checkEnglish: typeof saved.checkEnglish === 'boolean' ? saved.checkEnglish : DEFAULT_PREFS.checkEnglish,
    guessFirst: typeof saved.guessFirst === 'boolean' ? saved.guessFirst : DEFAULT_PREFS.guessFirst,
    quizKnown: typeof saved.quizKnown === 'boolean' ? saved.quizKnown : DEFAULT_PREFS.quizKnown,
    listenFirst: typeof saved.listenFirst === 'boolean' ? saved.listenFirst : DEFAULT_PREFS.listenFirst,
    listenTwice: typeof saved.listenTwice === 'boolean' ? saved.listenTwice : DEFAULT_PREFS.listenTwice,
    listenAgain: LISTEN_AGAIN.find((n) => n === saved.listenAgain) ?? DEFAULT_PREFS.listenAgain,
    slowLanguages: Array.isArray(saved.slowLanguages) ? LANGUAGE_ORDER.filter((l) => (saved.slowLanguages as unknown[]).includes(l)) : DEFAULT_PREFS.slowLanguages,
    situationsAzure: typeof saved.situationsAzure === 'boolean' ? saved.situationsAzure : DEFAULT_PREFS.situationsAzure,
    formQuiz: typeof saved.formQuiz === 'boolean' ? saved.formQuiz : DEFAULT_PREFS.formQuiz,
    explainInLanguage: typeof saved.explainInLanguage === 'boolean' ? saved.explainInLanguage : DEFAULT_PREFS.explainInLanguage,
    thaiToneMarks: typeof saved.thaiToneMarks === 'boolean' ? saved.thaiToneMarks : DEFAULT_PREFS.thaiToneMarks,
    topicImages: typeof saved.topicImages === 'boolean' ? saved.topicImages : DEFAULT_PREFS.topicImages,
    videos: typeof saved.videos === 'boolean' ? saved.videos : DEFAULT_PREFS.videos,
    podcasts: typeof saved.podcasts === 'boolean' ? saved.podcasts : DEFAULT_PREFS.podcasts,
    photosClaude: typeof saved.photosClaude === 'boolean' ? saved.photosClaude : DEFAULT_PREFS.photosClaude,
    offlineDownloads: OFFLINE_DOWNLOADS.find((o) => o === saved.offlineDownloads) ?? DEFAULT_PREFS.offlineDownloads,
    episodeOrder: EPISODE_ORDERS.find((o) => o === saved.episodeOrder) ?? DEFAULT_PREFS.episodeOrder,
    listeningActivity: typeof saved.listeningActivity === 'boolean' ? saved.listeningActivity : DEFAULT_PREFS.listeningActivity,
    podcastRate: PODCAST_RATES.find((r) => r === saved.podcastRate) ?? DEFAULT_PREFS.podcastRate,
    listenPage: LISTEN_PAGES.find((p) => p === saved.listenPage) ?? DEFAULT_PREFS.listenPage,
  };
}

/**
 * A podcast episode's speed in Up Next, as a podcast app offers it: one setting for every episode,
 * stepped through by the speed button (Now Playing). A text's speed is its own (`rate`, Slow).
 */
export const PODCAST_RATES = [1, 1.25, 1.5, 0.75] as const;
export type PodcastRate = (typeof PODCAST_RATES)[number];

/** The speed after `rate`, round again after the last. */
export function nextPodcastRate(rate: PodcastRate): PodcastRate {
  return PODCAST_RATES[(PODCAST_RATES.indexOf(rate) + 1) % PODCAST_RATES.length];
}

/** "1.25×". */
export const rateLabel = (rate: number): string => `${rate}×`;

/** Whether `language` offers the Slow speed (Settings, Read & Listen, Slow speed). */
export function hasSlow(p: Pick<Prefs, 'slowLanguages'>, language: GlossLanguage): boolean {
  return (p.slowLanguages as readonly GlossLanguage[]).includes(language);
}

/** The speed to play a line of `language` at: the chosen one, or normal where Slow is off. */
export function speedFor(p: Pick<Prefs, 'rate' | 'slowLanguages'>, language: GlossLanguage): number {
  return hasSlow(p, language) ? p.rate : NORMAL_RATE;
}
