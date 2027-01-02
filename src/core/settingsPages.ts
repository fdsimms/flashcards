/**
 * What Settings contains, as data: the pages (one per tab, each reached from Settings or from the
 * gear in that tab's header) and one entry per setting, so a search can find a setting without
 * knowing which page it's on.
 *
 * This is a search index, not a description of the UI: the rows stay written out in
 * `src/ui/SettingsPage.tsx` and `src/ui/Settings.tsx`, which is where a control's own state and
 * save-failure alert live. Its one obligation is to stay in step with them, so a row added there
 * gets an entry here (`tests/core/settingsPages.test.ts` holds the ids and pages to a list).
 */

export type SettingsPageId = 'today' | 'decks' | 'read' | 'lessons' | 'practice';

export interface SettingsPageInfo {
  id: SettingsPageId;
  /** The page's title, and the name of the tab or screen it belongs to. */
  title: string;
}

/** In the order Settings lists them: the tab bar's. */
export const SETTINGS_PAGES: readonly SettingsPageInfo[] = [
  { id: 'today', title: 'Today' },
  { id: 'decks', title: 'Decks and cards' },
  { id: 'read', title: 'Reading and listening' },
  { id: 'lessons', title: 'Audio lessons' },
  { id: 'practice', title: 'Practice' },
];

export function settingsPage(id: string | undefined): SettingsPageInfo | undefined {
  return SETTINGS_PAGES.find((p) => p.id === id);
}

export interface SettingsEntry {
  id: string;
  /**
   * The page it's on, `settings` for a row on Settings itself (Font, Voices, Anki...), or `deck`
   * for one of a deck's options, which opens the list of decks to pick which.
   */
  page: SettingsPageId | 'settings' | 'deck';
  label: string;
  /** Words that should find it that its label doesn't have. */
  keywords?: readonly string[];
  /** The screen the row opens, when it opens one of its own (a switch has none: its page is the destination). */
  route?: string;
}

/** The list of decks, each opening its Deck options (src/ui/DeckOptionsList.tsx). */
export const DECK_OPTIONS_LIST = '/deck-options-list';

export const SETTINGS_ENTRIES: readonly SettingsEntry[] = [
  { id: 'anki', page: 'settings', label: 'Anki', keywords: ['sync', 'import', 'export', 'apkg', 'server'], route: '/anki' },
  { id: 'backup', page: 'settings', label: 'Backup', keywords: ['restore', 'save', 'export', 'automatic'], route: '/backup' },
  { id: 'wanikani', page: 'settings', label: 'WaniKani', keywords: ['token', 'japanese', 'kanji', 'type', 'typing', 'answer', 'meaning', 'reading', 'guru', 'hand off', 'production', 'radical'], route: '/wanikani-settings' },
  { id: 'font', page: 'settings', label: 'Font', keywords: ['typeface', 'text', 'language', 'text size', 'english', 'thai'], route: '/app-font' },
  { id: 'voices', page: 'settings', label: 'Voices', keywords: ['text to speech', 'tts', 'azure', 'read aloud', 'speed', 'rate', 'slow'], route: '/voices' },
  { id: 'nativeRecordings', page: 'settings', label: 'Native recordings', keywords: ['native speaker', 'pronunciation', 'lingua libre', 'wiktionary', 'commons', 'audio'], route: '/voices' },
  { id: 'muteInSilentMode', page: 'settings', label: 'Mute in Silent Mode', keywords: ['silent switch', 'ring', 'ringer', 'mute', 'sound', 'quiet'], route: '/voices' },
  { id: 'volumeWarning', page: 'settings', label: 'Warn when the volume is above', keywords: ['volume', 'loud', 'speaker', 'sound', 'warning'], route: '/voices' },
  { id: 'speaking', page: 'settings', label: 'Speaking', keywords: ['answer by speaking', 'microphone', 'dictation', 'recognizer'], route: '/speaking' },
  { id: 'speaker', page: 'settings', label: 'Speaking about yourself', keywords: ['gender', 'masculine', 'feminine', 'pronouns', 'man', 'woman', 'thai polite ending', 'khrap', 'kha', 'krap', 'ครับ', 'ค่ะ', 'politeness'], route: '/speaking' },
  { id: 'pitchLine', page: 'settings', label: 'Pitch line in every language', keywords: ['record yourself', 'tone', 'intonation', 'pitch accent', 'pronunciation'], route: '/speaking' },
  { id: 'accentDictionary', page: 'settings', label: 'Japanese accent dictionary', keywords: ['pitch accent', 'accent', 'japanese', 'kanjium', 'reading', 'download'], route: '/speaking' },
  { id: 'norwegianTones', page: 'settings', label: 'Norwegian tone dictionary', keywords: ['tone', 'word tone', 'norwegian', 'nb uttale', 'pitch', 'dictionary'], route: '/speaking' },
  { id: 'deckOptions', page: 'settings', label: 'Deck options', keywords: ['per deck', 'each deck', 'subdeck'], route: DECK_OPTIONS_LIST },

  // A deck's own options (src/ui/DeckOptions.tsx and the parts beside it), found by name.
  { id: 'deckDailyGoal', page: 'deck', label: 'Keep to a daily goal', keywords: ['cards a day', 'workload', 'study load', 'new cards', 'optimize', 'tune'], route: DECK_OPTIONS_LIST },
  { id: 'deckGate', page: 'deck', label: 'Limit cards in progress', keywords: ['progress gate', 'cap', 'maximum', 'new cards'], route: DECK_OPTIONS_LIST },
  { id: 'deckAnkiOptions', page: 'deck', label: 'Anki options', keywords: ['preset', 'new card order', 'display order', 'sort', 'burying', 'siblings', 'leeches', 'easy days', 'play audio', 'answer timer', 'auto advance', 'steps', 'retention', 'fsrs', 'weights', 'optimize', 'evaluate'], route: DECK_OPTIONS_LIST },
  { id: 'deckCustomStudy', page: 'deck', label: 'Custom study', keywords: ['study more', 'extra', 'limit'], route: DECK_OPTIONS_LIST },
  { id: 'deckFrames', page: 'deck', label: 'Sentence frames', keywords: ['phrases', 'patterns', 'themes', 'slot', 'ordering', 'words for frames', 'cat::'], route: DECK_OPTIONS_LIST },
  { id: 'deckSkills', page: 'deck', label: 'Skill cards', keywords: ['drills', 'times', 'numbers', 'dates', 'prices', 'money', 'letters', 'consonants', 'vowels', 'classifiers', 'cases'], route: DECK_OPTIONS_LIST },
  { id: 'deckDrills', page: 'deck', label: 'New drill cards a day', keywords: ['drills', 'limit', 'say aloud'], route: DECK_OPTIONS_LIST },
  { id: 'deckPriority', page: 'deck', label: 'Tagged cards first', keywords: ['priority', 'tags'], route: DECK_OPTIONS_LIST },
  { id: 'deckFonts', page: 'deck', label: 'Card fonts', keywords: ['font', 'typeface', 'script'], route: DECK_OPTIONS_LIST },
  { id: 'deckDailyLimits', page: 'deck', label: 'New cards a day', keywords: ['most reviews a day', 'daily limits', 'maximum'], route: DECK_OPTIONS_LIST },
  { id: 'deckForms', page: 'deck', label: 'Forms practice', keywords: ['conjugation', 'declension', 'grammar'], route: DECK_OPTIONS_LIST },
  { id: 'deckAspect', page: 'deck', label: 'Ask imperfective or perfective', keywords: ['verb aspect', 'russian', 'polish'], route: DECK_OPTIONS_LIST },
  { id: 'deckLookalikes', page: 'deck', label: 'Lookalike words', keywords: ['confused', 'similar', 'apart', 'sooner'], route: DECK_OPTIONS_LIST },
  { id: 'deckRecordings', page: 'deck', label: 'Record audio', keywords: ['recordings', 'azure', 'voice'], route: DECK_OPTIONS_LIST },
  { id: 'deckNativeRecordings', page: 'deck', label: 'Native recordings', keywords: ['native speaker', 'lingua libre', 'wiktionary', 'commons', 'pronunciation'], route: DECK_OPTIONS_LIST },

  { id: 'todayPlan', page: 'today', label: "Today's plan", keywords: ['plan', 'daily', 'minutes', 'goal', 'routine', 'week', 'extras', 'drills', 'cram', 'easy text', 'listen first', 'by ear'], route: '/today-plan' },
  { id: 'reminder', page: 'today', label: 'Study reminder', keywords: ['notification', 'daily'], route: '/reminder' },
  { id: 'vacation', page: 'today', label: 'Vacation mode', keywords: ['pause', 'break', 'away'], route: '/vacation' },
  { id: 'catchUp', page: 'today', label: 'Catching up', keywords: ['backlog', 'overdue', 'behind', 'missed days', 'limit'], route: '/catch-up' },
  { id: 'tiltedCards', page: 'today', label: 'Tilted cards', keywords: ['tilt', 'angle', 'straight', 'slanted', 'crooked', 'pile', 'book', 'appearance'] },

  { id: 'answerButtons', page: 'decks', label: 'Answer buttons', keywords: ['again', 'hard', 'good', 'easy', 'rating'], route: '/answer-buttons' },
  { id: 'swipe', page: 'decks', label: 'Taps and swipes', keywords: ['swipe to answer', 'gesture', 'drag', 'tap areas', 'tap zones', 'good', 'again'], route: '/gestures' },
  { id: 'answerFirst', page: 'decks', label: 'Answer before you see it', keywords: ['say it', 'type it', 'speak', 'show answer', 'recall', 'reverse card', 'english side'] },
  { id: 'answerLanguages', page: 'decks', label: 'Languages to ask', keywords: ['answer before you see it', 'type it', 'say it', 'thai', 'typing', 'per language'], route: '/answer-languages' },
  { id: 'listenByItself', page: 'decks', label: 'Start listening by itself', keywords: ['say it', 'speak', 'microphone', 'hands free', 'automatic', 'answer by speaking'] },
  { id: 'hints', page: 'decks', label: 'Show romanization and translation', keywords: ['romaji', 'hint', 'answer'] },
  { id: 'answerReading', page: 'decks', label: 'Show reading and pronunciation', keywords: ['kana', 'furigana', 'ipa', 'hint', 'answer', 'romaji'] },
  { id: 'hook', page: 'decks', label: 'Ask for your own mnemonic', keywords: ['hook', 'memory hint'] },
  { id: 'senseCount', page: 'decks', label: 'Show number of meanings and readings', keywords: ['senses', 'how many meanings', 'how many readings'] },
  { id: 'genderCue', page: 'decks', label: "Show a noun's gender on the English side", keywords: ['gender color', 'article', 'masculine', 'feminine', 'neuter', 'reverse card'] },
  { id: 'showIntervals', page: 'decks', label: 'Show intervals on answer buttons', keywords: ['next review time', 'estimate', 'hide'] },
  { id: 'showRemaining', page: 'decks', label: 'Show remaining card count', keywords: ['due count', 'counts', 'hide', 'numbers'] },
  { id: 'answerTiming', page: 'decks', label: 'Show answer timing', keywords: ['diagnostic', 'speed', 'slow', 'lag', 'milliseconds', 'opening', 'loading'] },
  { id: 'flagNames', page: 'decks', label: 'Flag names', keywords: ['rename flag', 'flags', 'red', 'colors'], route: '/flag-names' },
  { id: 'thaiSize', page: 'decks', label: 'Thai text size', keywords: ['script', 'larger', 'bigger'], route: '/thai-text-size' },
  { id: 'furigana', page: 'decks', label: 'Furigana', keywords: ['kanji', 'reading', 'japanese', 'ruby'], route: '/furigana' },
  { id: 'scheduling', page: 'decks', label: 'Scheduling', keywords: ['next day starts', 'day start', 'rollover', 'learn ahead', 'time limit', 'timebox', 'review limit', 'parent limits', 'load balancer'], route: '/scheduling' },
  { id: 'languages', page: 'decks', label: 'Languages', keywords: ['learning', 'maintaining', 'maintain', 'maintenance', 'pause a language', 'stop new cards', 'new cards', 'too many languages', 'easy text'], route: '/languages' },
  { id: 'timeBudget', page: 'decks', label: 'Daily time budget', keywords: ['minutes a day', 'time limit', 'new cards', 'daily goal', 'weight', 'share', 'languages', 'study time'], route: '/time-budget' },
  { id: 'noteTypes', page: 'decks', label: 'Note types', keywords: ['card types', 'templates', 'styling', 'css', 'front', 'back', 'models', 'layout'], route: '/note-types' },
  { id: 'checkDatabase', page: 'decks', label: 'Check database', keywords: ['check database', 'repair', 'fix', 'corrupt', 'integrity', 'problems'], route: '/check-database' },
  { id: 'checkMedia', page: 'decks', label: 'Check media', keywords: ['media', 'images', 'sounds', 'audio files', 'unused files', 'missing files', 'pictures'], route: '/check-media' },
  { id: 'emptyCards', page: 'decks', label: 'Empty cards', keywords: ['empty cards', 'blank cards', 'delete cards', 'clean up'], route: '/empty-cards' },

  { id: 'readerOn', page: 'read', label: 'Server', keywords: ['reading', 'listening', 'passphrase', 'sign in', 'turn on', 'turn off', 'texts', 'stories', 'server', 'share counts', 'crams', 'dundundun'], route: '/read-settings' },
  { id: 'readListening', page: 'read', label: 'Texts, videos and podcasts', keywords: ['reading', 'listening', 'voices', 'highlight', 'slow', 'meanings', 'word forms', 'explain', 'lock screen', 'dynamic island', 'offline', 'download'], route: '/read-listening' },
  { id: 'podcasts', page: 'read', label: 'Podcasts', keywords: ['podcast', 'transcript', 'episode', 'apple podcasts', 'listen'], route: '/read-listening' },
  { id: 'autoPrepareLimit', page: 'read', label: 'Preparing automatically', keywords: ['prepare', 'automatic', 'new episodes', 'new videos', 'limit', 'month', 'monthly', 'cost', 'spent', 'translate'], route: '/episode-downloads' },
  { id: 'episodeDownloads', page: 'read', label: 'Podcast downloads', keywords: ['download', 'offline', 'storage', 'space', 'wi-fi', 'wifi', 'cellular', 'remove after playing', 'new episodes', 'episode'], route: '/episode-downloads' },
  { id: 'handsFreeSend', page: 'read', label: 'Hands-free: send my line', keywords: ['situations', 'conversation', 'just talk', 'hands-free', 'pause', 'quiet', 'wait', 'cut off', 'microphone'], route: '/read-listening' },
  { id: 'justTalkMemory', page: 'read', label: 'What Just talk remembers', keywords: ['situations', 'conversation', 'friend', 'memory', 'forget', 'chat', 'call'], route: '/just-talk-memory' },
  { id: 'conversationCopies', page: 'read', label: 'Copy conversations to your server', keywords: ['situations', 'just talk', 'past conversations', 'save', 'history', 'privacy', 'claude', 'audit'], route: '/read-listening' },
  { id: 'photosClaude', page: 'read', label: 'Read photos with Claude', keywords: ['photo', 'camera', 'picture', 'screenshot', 'menu', 'sign', 'claude'], route: '/read-listening' },
  { id: 'videos', page: 'read', label: 'Videos', keywords: ['youtube', 'subtitles', 'captions', 'watch', 'video'], route: '/read-listening' },
  { id: 'keepPlaying', page: 'read', label: 'Keep playing the shelf', keywords: ['up next', 'queue', 'autoplay', 'continuous', 'listening'], route: '/read-listening' },
  { id: 'readDaily', page: 'read', label: 'Daily reading tasks', keywords: ['dundundun', 'rotate', 'every day', 'tasks', 'languages', 'today'], route: '/read-daily-tasks' },
  { id: 'register', page: 'read', label: 'Register', keywords: ['formal', 'casual', 'everyday', 'polite', 'informal', 'how people talk', 'style', 'tone'], route: '/read-language' },
  { id: 'readLanguage', page: 'read', label: 'Language settings', keywords: ['grammar', 'vocabulary', 'level', 'voices'], route: '/read-language' },

  { id: 'narrator', page: 'lessons', label: 'Narrator', keywords: ['voice', 'audio lessons'], route: '/read-narrator' },
  { id: 'lessonWait', page: 'lessons', label: 'Wait for my answer', keywords: ['pause', 'continue', 'stop', 'respond', 'audio lessons'] },
  { id: 'lessonListen', page: 'lessons', label: 'Carry on when I stop talking', keywords: ['microphone', 'hands-free', 'listen', 'audio lessons'] },
  { id: 'lessonPlayBack', page: 'lessons', label: 'Play my answer back', keywords: ['microphone', 'record', 'hear yourself', 'take', 'audio lessons'] },

  { id: 'strokeOrder', page: 'practice', label: 'Stroke order (Japanese)', keywords: ['writing by hand', 'kanji', 'kana', 'strokes', 'kanjivg', 'download'] },
];

/** The entries whose label or keywords have every word of `query` in them (a prefix of a word counts), in list order. A blank query finds nothing. */
export function searchSettings(query: string, entries: readonly SettingsEntry[] = SETTINGS_ENTRIES): SettingsEntry[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  return entries.filter((e) => {
    const have = [e.label, ...(e.keywords ?? [])].join(' ').toLowerCase().split(/[\s,]+/);
    return words.every((w) => have.some((h) => h.startsWith(w)));
  });
}

/** Where choosing a found setting goes: its own screen, or the page it's on, with its id so the screen scrolls to its row (`useSettingFocus`). */
export function settingTarget(e: SettingsEntry): { path: string; params: Record<string, string> } {
  return e.route ? { path: e.route, params: { setting: e.id } } : { path: '/settings-page', params: { page: e.page, setting: e.id } };
}

/** The page a found setting is on, as its row says it. */
export function settingPageTitle(e: SettingsEntry): string {
  return e.page === 'settings' ? 'Settings' : e.page === 'deck' ? 'Deck options' : settingsPage(e.page)!.title;
}
