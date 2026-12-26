import type { Note } from '../../src/core/types';
import { adjectiveNote } from './nouns';

/** Norwegian and Japanese adjectives for the lesson tests, made up here: everyday ones, never a learner's own notes. */

/** "stor stort store store": the word, then with an et word, with more than one, and after den. */
const norwegian = (words: string, tags: readonly string[] = ['cat::quality']): Note => {
  const [entry, neuter, plural, definite = plural] = words.split(' ');
  return { ...adjectiveNote(entry, { 'indefinite · neuter': neuter, 'indefinite · plural': plural, 'definite · singular': definite }), tags: [...tags] };
};
export const NORWEGIAN = {
  dyr: norwegian('dyr dyrt dyre'),
  grønn: norwegian('grønn grønt grønne'),
  billig: norwegian('billig billig billige'),
  sulten: norwegian('sulten sultent sultne'),
  sunn: norwegian('sunn sunt sunne', []),
  liten: norwegian('liten lite små lille'),
  bra: norwegian('bra bra bra'),
};
const noun = (article: string, gender: string, words: string): Note => {
  const [entry, definite, plural, definites] = words.split(' ');
  return { ...adjectiveNote(entry, {}), tags: ['cat::thing'], fields: { Entry: `${article} ${entry}`, Meaning: '', PartOfSpeech: 'noun', Gender: gender, Forms: `definite · singular: ${definite}<br>indefinite · plural: ${plural}<br>definite · plural: ${definites}` } };
};
export const NORWEGIAN_NOUNS = { stol: noun('en', 'm', 'stol stolen stoler stolene'), bord: noun('et', 'n', 'bord bordet bord bordene'), flaske: noun('ei', 'f', 'flaske flaska flasker flaskene') };

const japanese = (entry: string, lines: readonly string[]): Note => ({ ...adjectiveNote(entry, Object.fromEntries(lines.map((l) => l.split(': ')))), tags: [] });
const i = (entry: string, stem = entry.slice(0, -1)) => japanese(entry, [
  `polite · present: ${entry}です`, `polite · past: ${stem}かったです`, `polite · negative: ${stem}くないです / ${stem}くありません`, `polite · past negative: ${stem}くなかったです`,
  `past · plain: ${stem}かった`, `negative · plain: ${stem}くない`, `negative · plain past: ${stem}くなかった`, `te-form · plain: ${stem}くて`, `adverb · plain: ${stem}く`, `conditional · ば: ${stem}ければ`,
]);
const na = (entry: string, word = entry) => japanese(entry, [
  `polite · present: ${word}です`, `polite · past: ${word}でした`, `polite · negative: ${word}じゃないです / ${word}ではありません`, `polite · past negative: ${word}じゃなかったです`,
  `past · plain: ${word}だった`, `negative · plain: ${word}じゃない / ${word}ではない`, `negative · plain past: ${word}じゃなかった`, `te-form · plain: ${word}で`, `adverb · plain: ${word}に`, `before a noun · plain: ${word}な`, `conditional · なら: ${word}なら`,
]);
export const JAPANESE = { 新しい: i('新しい'), かわいい: i('かわいい'), 便利: na('便利'), きらい: na('きらい'), 元気な: na('元気な', '元気'), いい: i('いい', 'よ'), かっこいい: i('かっこいい', 'かっこよ') };
