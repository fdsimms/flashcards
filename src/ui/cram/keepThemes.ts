import type { NoteStore } from '../../anki/noteService';
import { withThemes } from '../../core/cram';
import { talkOf, type ThemeWord } from '../../core/cramThemes';
import type { CramTheme } from '../../reader/api';
import { cramsNow, saveCram } from '../useCrams';
import { setThemeState } from './themeStore';

/**
 * Keeps talking points chosen from the ideas on the cram `cramId` (which takes the first one's name when
 * it had only a stand-in, `withThemes`), and hands their words to planning's words step (`planned`),
 * which adds the ones left checked. Read as the cram is now, so a change saved meanwhile isn't lost.
 */
export async function keepThemes(repo: NoteStore, cramId: string, themes: CramTheme[], wordsOf: ThemeWord[][]): Promise<void> {
  const now = cramsNow().find((x) => x.id === cramId);
  if (!now) return;
  await saveCram(repo, withThemes(now, themes.map(talkOf)));
  const seen = new Set<string>();
  const words = wordsOf.flat().filter((w) => !seen.has(w.noteId) && !!seen.add(w.noteId));
  setThemeState({ planned: { cramId, titles: themes.map((t) => t.title), words, newWords: themes.flatMap((t) => t.new_words) } });
}
