import { expect, test } from 'vitest';
import { DEFAULT_PREFS, hasSlow, nextPodcastRate, parsePrefs, rateLabel, speedFor, type PodcastRate } from '../../src/reader/prefs';

test('saved settings come back', () => {
  expect(parsePrefs(JSON.stringify({ rate: 0.65, highlight: true, markNames: false, paragraphs: false, thaiFont: 'loopless', textSize: 'larger', followWords: false, shareCounts: true, hiddenMarks: ['stretch', 'marked'], checkEnglish: true, guessFirst: false, quizKnown: true, listenFirst: true, listenTwice: true, listenAgain: 3, situationsAzure: true, formQuiz: false, slowLanguages: ['th', 'pl'], explainInLanguage: true, thaiToneMarks: true, topicImages: true, offlineDownloads: 'any', episodeOrder: 'oldest', listeningActivity: false, videos: true, podcasts: true, photosClaude: true, listenPage: 'podcasts', podcastRate: 1.25 }))).toEqual({ rate: 0.65, highlight: true, markNames: false, paragraphs: false, thaiFont: 'loopless', textSize: 'larger', followWords: false, shareCounts: true, hiddenMarks: ['stretch', 'marked'], checkEnglish: true, guessFirst: false, quizKnown: true, listenFirst: true, listenTwice: true, listenAgain: 3, situationsAzure: true, formQuiz: false, slowLanguages: ['th', 'pl'], explainInLanguage: true, thaiToneMarks: true, topicImages: true, offlineDownloads: 'any', episodeOrder: 'oldest', listeningActivity: false, videos: true, podcasts: true, photosClaude: true, listenPage: 'podcasts', podcastRate: 1.25 });
});

test('nothing saved, or something unreadable, gives the defaults', () => {
  expect(parsePrefs(null)).toEqual(DEFAULT_PREFS);
  expect(parsePrefs('not json')).toEqual(DEFAULT_PREFS);
  expect(parsePrefs('null')).toEqual(DEFAULT_PREFS);
});

test("a speed the reader doesn't offer falls back on its own", () => {
  expect(parsePrefs(JSON.stringify({ rate: 2, highlight: true }))).toEqual({ ...DEFAULT_PREFS, rate: 1, highlight: true });
  expect(parsePrefs(JSON.stringify({ rate: 0.65, highlight: 'yes' }))).toEqual({ ...DEFAULT_PREFS, rate: 0.65, highlight: false });
  // One of the four speeds the reader once offered below normal is slow now.
  expect(parsePrefs(JSON.stringify({ rate: 0.7 })).rate).toBe(0.65);
  expect(parsePrefs(JSON.stringify({ rate: 0.9 })).rate).toBe(0.65);
});

test('a Thai font the reader doesn\'t offer falls back to looped', () => {
  expect(parsePrefs(JSON.stringify({ thaiFont: 'comic' })).thaiFont).toBe('looped');
});

test('a text size the reader does not offer falls back to the default', () => {
  expect(parsePrefs(JSON.stringify({ textSize: 'huge' })).textSize).toBe('default');
});

test('names are marked unless the reader turned that off', () => {
  expect(DEFAULT_PREFS.markNames).toBe(true);
  expect(parsePrefs(JSON.stringify({ markNames: false })).markNames).toBe(false);
  expect(parsePrefs(JSON.stringify({ markNames: 'no' })).markNames).toBe(true);
});

test('the listening Live Activity is shown unless the reader turned it off', () => {
  expect(DEFAULT_PREFS.listeningActivity).toBe(true);
  expect(parsePrefs(JSON.stringify({ listeningActivity: false })).listeningActivity).toBe(false);
  expect(parsePrefs(JSON.stringify({ listeningActivity: 'no' })).listeningActivity).toBe(true);
});

test('counts are sent to the server only once that is turned on', () => {
  expect(DEFAULT_PREFS.shareCounts).toBe(false);
  expect(parsePrefs(JSON.stringify({ shareCounts: 'yes' })).shareCounts).toBe(false);
  expect(parsePrefs(JSON.stringify({ shareCounts: true })).shareCounts).toBe(true);
});

test('the word being spoken is lit unless the reader turned that off', () => {
  expect(DEFAULT_PREFS.followWords).toBe(true);
  expect(parsePrefs(JSON.stringify({ followWords: false })).followWords).toBe(false);
  expect(parsePrefs(JSON.stringify({ followWords: 'no' })).followWords).toBe(true);
});

test('every mark shows unless the reader switched it off, and an unknown one is dropped', () => {
  expect(DEFAULT_PREFS.hiddenMarks).toEqual([]);
  expect(parsePrefs(JSON.stringify({ hiddenMarks: ['known', 'sparkle', 'practice', 'known'] })).hiddenMarks).toEqual(['practice', 'known']);
  expect(parsePrefs(JSON.stringify({ hiddenMarks: 'known' })).hiddenMarks).toEqual([]);
});

test('guessing before the meaning is on and the quiz off until chosen', () => {
  expect(DEFAULT_PREFS.guessFirst).toBe(true);
  expect(DEFAULT_PREFS.quizKnown).toBe(false);
  expect(parsePrefs(JSON.stringify({ guessFirst: false })).guessFirst).toBe(false);
  expect(parsePrefs(JSON.stringify({ quizKnown: true })).quizKnown).toBe(true);
  expect(parsePrefs(JSON.stringify({ guessFirst: 'no', quizKnown: 1 }))).toMatchObject({ guessFirst: true, quizKnown: false });
});

test('listening before reading is off until chosen', () => {
  expect(DEFAULT_PREFS.listenFirst).toBe(false);
  expect(parsePrefs(JSON.stringify({ listenFirst: true })).listenFirst).toBe(true);
  expect(parsePrefs(JSON.stringify({ listenFirst: 'yes' })).listenFirst).toBe(false);
});

test('listening twice before reading is off until chosen', () => {
  expect(DEFAULT_PREFS.listenTwice).toBe(false);
  expect(parsePrefs(JSON.stringify({ listenTwice: true })).listenTwice).toBe(true);
  expect(parsePrefs(JSON.stringify({ listenTwice: 2 })).listenTwice).toBe(false);
});

test('a finished text is offered to hear again once unless chosen otherwise', () => {
  expect(DEFAULT_PREFS.listenAgain).toBe(1);
  expect(parsePrefs(JSON.stringify({ listenAgain: 0 })).listenAgain).toBe(0);
  expect(parsePrefs(JSON.stringify({ listenAgain: 3 })).listenAgain).toBe(3);
  // Two isn't a choice, and anything else falls back.
  expect(parsePrefs(JSON.stringify({ listenAgain: 2 })).listenAgain).toBe(1);
  expect(parsePrefs(JSON.stringify({ listenAgain: 'three' })).listenAgain).toBe(1);
});

test('every language but Spanish and French offers Slow until the owner says otherwise', () => {
  expect(DEFAULT_PREFS.slowLanguages).toEqual(['th', 'de', 'el', 'en', 'ja', 'nb', 'pl', 'ru']);
  expect(parsePrefs(JSON.stringify({ slowLanguages: ['es', 'th', 'klingon', 'th'] })).slowLanguages).toEqual(['th', 'es']);
  expect(parsePrefs(JSON.stringify({ slowLanguages: [] })).slowLanguages).toEqual([]);
  expect(parsePrefs(JSON.stringify({ slowLanguages: 'th' })).slowLanguages).toEqual(DEFAULT_PREFS.slowLanguages);
});

test('a language without Slow plays at normal speed whatever speed was chosen', () => {
  const p = { rate: 0.65, slowLanguages: ['th' as const] };
  expect(hasSlow(p, 'th')).toBe(true);
  expect(speedFor(p, 'th')).toBe(0.65);
  expect(hasSlow(p, 'es')).toBe(false);
  expect(speedFor(p, 'es')).toBe(1);
});

test('Explain is in English unless the reader chose the language', () => {
  expect(DEFAULT_PREFS.explainInLanguage).toBe(false);
  expect(parsePrefs(JSON.stringify({ explainInLanguage: true, thaiToneMarks: true, topicImages: true })).explainInLanguage).toBe(true);
  expect(parsePrefs(JSON.stringify({ explainInLanguage: 'yes' })).explainInLanguage).toBe(false);
});

test('the form quiz is on unless the reader turned it off', () => {
  expect(DEFAULT_PREFS.formQuiz).toBe(true);
  expect(parsePrefs(JSON.stringify({ formQuiz: false })).formQuiz).toBe(false);
  expect(parsePrefs(JSON.stringify({ formQuiz: 'no' })).formQuiz).toBe(true);
});

test('Thai IPA shows tone letters unless the reader chose accent marks', () => {
  expect(DEFAULT_PREFS.thaiToneMarks).toBe(false);
  expect(parsePrefs(JSON.stringify({ thaiToneMarks: true, topicImages: true })).thaiToneMarks).toBe(true);
  expect(parsePrefs(JSON.stringify({ thaiToneMarks: 1 })).thaiToneMarks).toBe(false);
});

test('downloads for offline on Wi-Fi only until told otherwise', () => {
  expect(parsePrefs(null).offlineDownloads).toBe('wifi');
  expect(parsePrefs(JSON.stringify({ offlineDownloads: 'off' })).offlineDownloads).toBe('off');
  expect(parsePrefs(JSON.stringify({ offlineDownloads: 'always' })).offlineDownloads).toBe('wifi');
});

test('episodeOrder is newest first unless saved otherwise, and ignores anything else', () => {
  expect(parsePrefs(null).episodeOrder).toBe('newest');
  expect(parsePrefs(JSON.stringify({ episodeOrder: 'oldest' })).episodeOrder).toBe('oldest');
  expect(parsePrefs(JSON.stringify({ episodeOrder: 'random' })).episodeOrder).toBe('newest');
});

test("keeps a podcast speed it offers, and steps through them round again", () => {
  expect(parsePrefs(JSON.stringify({ podcastRate: 1.5 })).podcastRate).toBe(1.5);
  expect(parsePrefs(JSON.stringify({ podcastRate: 3 })).podcastRate).toBe(1);
  expect([1, 1.25, 1.5, 0.75].map((r) => nextPodcastRate(r as PodcastRate))).toEqual([1.25, 1.5, 0.75, 1]);
  expect(rateLabel(1.25)).toBe('1.25×');
});

test('listenPage is Lessons unless another page was picked, and ignores anything else', () => {
  expect(parsePrefs(null).listenPage).toBe('lessons');
  expect(parsePrefs(JSON.stringify({ listenPage: 'videos' })).listenPage).toBe('videos');
  expect(parsePrefs(JSON.stringify({ listenPage: 'watch' })).listenPage).toBe('lessons');
});
