import { GRAMMAR_POINTS } from '../../src/core/grammar';
import { CASE_LANGUAGES } from '../../src/tools/cases';
import { contrastSetsFor, contrastTitle } from '../../src/tools/contrasts';
import { grammarBook } from '../../src/tools/grammarBook/book';
import { contrastWords } from '../../src/tools/grammarBook/contrastPage';
import { ELSEWHERE_PAGES } from '../../src/tools/grammarBook/elsewhere';
import { RUSSIAN_WHY_LINES } from '../../src/tools/grammarBook/whyRussian';
import { ASPECT_USES } from '../../src/tools/russian/aspectUses';
import { GOING_PERSONS, GOING_PREFIX_NOTE, GOING_PREFIXES, GOING_ROWS } from '../../src/tools/russian/going';

/** Every line of Russian the grammar book shows with its stress marked, with the page it's marked for. */
export function russianBookLines(): { page?: string; text: string }[] {
  const book = grammarBook('ru')!;
  const contrast = contrastSetsFor('ru').flatMap((set) => [contrastTitle(set), ...(['masculine', 'feminine'] as const).flatMap((speaker) => contrastWords(set.id, speaker).flatMap(({ word, sentences }) => [word.word, word.rule, ...sentences.map((s) => s.filled)]))]);
  return [
    ...GRAMMAR_POINTS.filter((p) => p.language === 'ru').flatMap((p) => [p.explanation, p.example].map((text) => ({ page: p.id, text }))),
    ...book.pages.flatMap((p) => [p.explanation, p.more ?? ''].map((text) => ({ page: p.id, text }))),
    ...[
      ...book.cases.flatMap((c) => [c.one, c.many, ...(c.uses ?? []).map((u) => u.text)]),
      ...ELSEWHERE_PAGES.flatMap((p) => p.lines),
      ...book.goals.flatMap((g) => g.rows.map((r) => r.example)),
      ...CASE_LANGUAGES.ru!.governors.flatMap((g) => [g.word, g.example.text]),
      ...ASPECT_USES.flatMap((v) => [v.verb, ...v.uses.map((u) => u.text)]),
      ...GOING_ROWS.flatMap((r) => r.verbs.flatMap((v) => [v.verb, v.text, ...v.forms])),
      ...GOING_PERSONS, GOING_PREFIX_NOTE,
      ...GOING_PREFIXES.map((p) => `${p.before}${p.prefix}${p.after}`),
      ...RUSSIAN_WHY_LINES,
      ...contrast,
    ].map((text) => ({ text })),
  ];
}
