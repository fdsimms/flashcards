/**
 * What a screen says about the person's server when a feature needs it: "your server", and where it's
 * turned on. "Read & Listen" is only what the code and docs call that part of the server; nothing on
 * screen has the name (tests/noOldServerName.test.ts), so a message built from it sends people looking
 * for something that isn't there.
 */
import { SETTINGS_ENTRIES, settingsPage } from './settingsPages';

const label = (id: string) => SETTINGS_ENTRIES.find((e) => e.id === id)!.label;

/** The page of Settings with the server's switch and everything about reading and listening. */
export const READING_SETTINGS = `Settings, ${settingsPage('read')!.title}`;
/** Where the server is turned on (`/read-settings`). */
export const SERVER_SETTING = `${READING_SETTINGS}, ${label('readerOn')}`;
/** Where a language's deck is chosen (`/read-language`). */
export const LANGUAGE_SETTING = `${READING_SETTINGS}, ${label('readLanguage')}`;
/** The name of the page with the videos, podcasts, photos and offline switches (`/read-listening`). */
export const LISTENING_PAGE = label('readListening');
/** Where that page is. "under", since its name has a comma of its own. */
export const LISTENING_SETTING = `${READING_SETTINGS}, under ${LISTENING_PAGE}`;

export const TURN_ON_SERVER = `Turn it on in ${SERVER_SETTING}.`;
/** Beside something that can't be opened while the server is off. */
export const USES_SERVER = `Uses your server. ${TURN_ON_SERVER}`;
/** A cram's words are in none of the languages texts, lessons and conversations come in. */
export const NEEDS_LANGUAGE = 'Needs words in a language Franki supports.';
/** The server answers, but has no version of a feature this app does. `next` is what to do after waiting. */
export const serverOutdated = (next: string) => `Your server hasn't been updated for this yet. It updates itself within about 15 minutes of a new version, so ${next}.`;
/** The server has no Claude key: what it can't do for that, and what to do after adding one. */
export const noClaudeKey = (cant: string, next: string) => `Your server has no Claude key, so it can't ${cant}. Add the key to the server's settings, then ${next}.`;
