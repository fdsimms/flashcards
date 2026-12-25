import { speechLangFor, isOmnilanguage } from '../../core/cards';
import { exampleParts, grammarPoint } from '../../core/grammar';
import type { Note } from '../../core/types';
import type { Language } from '../../reader/api';

/** A point of another language with how it differs, or, where the catalog has no point about it, that language's own example. */
type Compared = { point: string; line: string } | { language: Language; name: string; example: string; english: string; line: string };

/**
 * "In your other languages" on a page of the grammar book: how a language the learner also has a deck for does the same
 * thing, in a line, with that point's own example from the catalog. Written once, by page, and only where the comparison
 * says something: a page with none has no such part.
 */
const ELSEWHERE: Readonly<Record<string, readonly Compared[]>> = {
  'pl.accusative': [
    { point: 'ru.accusative', line: "The same job, and where you're going after в and на." },
    { point: 'de.accusative', line: 'Only the words for masculine nouns change: der becomes den.' },
    { point: 'el.accusative', line: 'The same job, and after almost every preposition.' },
  ],
  'pl.genitive': [
    { point: 'ru.genitive', line: "The same jobs, and for what there isn't, after нет." },
    { point: 'de.genitive', line: 'Mostly for whose something is.' },
    { point: 'el.genitive', line: 'For whose something is, and who something is given to.' },
  ],
  'pl.negation': [
    { point: 'ru.genitive', line: 'Always after нет, and less often than in Polish after other negatives.' },
    { point: 'th.negation', line: 'ไม่ goes right before the verb too, and nothing else changes.' },
  ],
  'pl.locative': [{ point: 'ru.prepositional', line: 'The same case under another name, and it only comes after a preposition there too.' }],
  'pl.instrumental': [{ point: 'ru.instrumental', line: 'The same jobs.' }],
  'pl.dative': [
    { point: 'ru.dative', line: 'The same jobs.' },
    { point: 'de.dative', line: 'The same job, and after mit, von, zu, bei and aus.' },
    { point: 'el.genitive', line: 'The genitive says who something is given to.' },
  ],
  'pl.possessive': [{ point: 'th.possessive', line: 'ของ and the person, after the thing.' }],
  'pl.demonstratives': [{ point: 'th.this_that', line: 'After the noun and its classifier, and it never changes.' }],
  'pl.comparative': [
    { point: 'ru.comparative', line: 'An ending there too, with чем for "than".' },
    { point: 'th.comparison', line: 'กว่า after the word, which never changes.' },
  ],
  'pl.superlative': [{ point: 'th.superlative', line: 'ที่สุด after the word, which never changes.' }],
  'pl.formal': [
    { point: 'ja.masu', line: "The verb's ending says it." },
    { point: 'th.particles', line: 'A word at the end says it: ครับ from a man, ค่ะ from a woman.' },
  ],
  'pl.past': [
    { point: 'ru.past', line: 'Changes for he, she and they too, but not for I or you.' },
    { point: 'es.preterite', line: "One of two pasts: this one for what's finished, the imperfect for what was going on." },
    { point: 'fr.passe_compose', line: 'Made with avoir or être. The imperfect is for what was going on.' },
    { point: 'de.perfect', line: 'The everyday past, made with haben or sein.' },
    { point: 'el.past', line: "One of two pasts: this one for what's finished, the imperfect for what was going on." },
    { point: 'nb.past', line: 'One form for everyone.' },
    { point: 'ja.past', line: 'One form for everyone.' },
  ],
  'pl.future': [
    { point: 'ru.future', line: 'Made the same way: буду and the infinitive.' },
    { point: 'de.future', line: 'werden and the infinitive, which goes last.' },
    { point: 'th.future', line: 'จะ before the verb, which never changes.' },
  ],
  'pl.imperfective': [
    { point: 'ru.imperfective', line: 'The same pairs of verbs, used the same way.' },
    { point: 'es.imperfect', line: 'In the past, the imperfect does this job.' },
    { point: 'fr.imperfect', line: 'In the past, the imperfect does this job.' },
    { point: 'el.imperfect', line: 'In the past, the imperfect does this job.' },
  ],
  'pl.perfective': [
    { point: 'ru.perfective', line: 'The same pairs of verbs, used the same way.' },
    { point: 'es.preterite', line: 'In the past, the preterite does this job.' },
    { point: 'fr.passe_compose', line: 'In the past, the passé composé does this job.' },
    { point: 'el.past', line: 'In the past, the simple past does this job.' },
  ],
  'pl.modals': [
    { point: 'de.modals', line: 'With an infinitive too, which goes last.' },
    { point: 'el.na', line: 'να and a form that says who, since Greek has no infinitive.' },
    { point: 'th.must', line: 'ต้อง before the verb, which never changes.' },
    { point: 'ja.tai', line: 'An ending on the verb, for what you want to do.' },
  ],
  'pl.imperative': [
    { point: 'ru.imperative', line: 'Which verb of the pair you use matters there too.' },
    { point: 'ja.te_kudasai', line: 'A polite request, made from the て form.' },
  ],
  'pl.conditional': [
    { point: 'ru.conditional', line: 'бы stays the same for everyone.' },
    { point: 'es.conditional', line: 'An ending on the verb, with no other word.' },
    { point: 'fr.conditional', line: 'An ending on the verb, with no other word.' },
    { point: 'de.subjunctive', line: 'würde and the infinitive, for most verbs.' },
  ],
  'pl.czy': [{ point: 'th.yes_no', line: 'The question word goes at the end.' }],
  'pl.book.question-words': [{ point: 'th.question_words', line: 'The question word stays where the answer would go.' }],
  'pl.that': [
    { point: 'de.subordinate', line: 'The verb goes last after dass.' },
    { point: 'th.think_that', line: 'ว่า, in the same place as in English.' },
  ],
  'pl.because': [
    { point: 'de.subordinate', line: 'The verb goes last after weil.' },
    { point: 'th.because', line: 'เพราะ, in the same place as in English.' },
  ],
  'pl.if': [
    { point: 'th.if', line: 'ถ้า, in the same place as in English.' },
    { point: 'ja.conditional', line: 'An ending on the verb says it.' },
    { point: 'es.imperfect_subjunctive', line: "For what isn't so, si and this form, as gdyby does." },
  ],
  'pl.purpose': [{ point: 'el.na', line: 'να does this job, and several others.' }],
  'pl.relative': [{ point: 'th.relative', line: 'ที่ for all of them, and it never changes.' }],
  'pl.numbers': [
    { point: 'ru.genitive', line: 'The genitive plural after five and up too. After two, three and four it is the genitive singular.' },
    { point: 'th.classifiers', line: 'The number comes after the noun, with its classifier.' },
  ],
  'ru.accusative': [
    { point: 'pl.accusative', line: "The same job, and where you're going after na." },
    { point: 'de.accusative', line: 'Only the words for masculine nouns change: der becomes den.' },
    { point: 'el.accusative', line: 'The same job, and after almost every preposition.' },
  ],
  'ru.genitive': [
    { point: 'pl.genitive', line: 'The same jobs, and after any verb with nie.' },
    { point: 'de.genitive', line: 'Mostly for whose something is.' },
    { point: 'el.genitive', line: 'For whose something is, and who something is given to.' },
  ],
  'ru.there_isnt': [
    { point: 'pl.negation', line: 'Nie ma takes the genitive too, and so does any other verb with nie.' },
    { point: 'th.negation', line: 'ไม่มี, and nothing else changes.' },
  ],
  'ru.prepositional': [{ point: 'pl.locative', line: 'The same case under another name, and it only comes after a preposition there too.' }],
  'ru.instrumental': [{ point: 'pl.instrumental', line: 'The same jobs, and after "am" and "is" too.' }],
  'ru.dative': [
    { point: 'pl.dative', line: 'The same jobs.' },
    { point: 'de.dative', line: 'The same job, and after mit, von, zu, bei and aus.' },
    { point: 'el.genitive', line: 'The genitive says who something is given to.' },
  ],
  'ru.possessive': [
    { point: 'pl.possessive', line: 'Changes with the thing there too.' },
    { point: 'th.possessive', line: 'ของ and the person, after the thing.' },
  ],
  'ru.demonstratives': [{ point: 'th.this_that', line: 'After the noun and its classifier, and it never changes.' }],
  'ru.comparative': [
    { point: 'pl.comparative', line: 'An ending there too, with niż or od for "than".' },
    { point: 'th.comparison', line: 'กว่า after the word, which never changes.' },
  ],
  'ru.superlative': [
    { point: 'pl.superlative', line: 'Naj- at the front of the word says it.' },
    { point: 'th.superlative', line: 'ที่สุด after the word, which never changes.' },
  ],
  'ru.formal': [
    { point: 'pl.formal', line: 'Pan or pani, with the verb as for "he" or "she".' },
    { point: 'th.particles', line: 'A word at the end says it: ครับ from a man, ค่ะ from a woman.' },
    { point: 'ja.masu', line: "The verb's ending says it." },
  ],
  'ru.past': [
    { point: 'pl.past', line: 'Changes for he, she and they too, and for I and you.' },
    { point: 'es.preterite', line: "One of two pasts: this one for what's finished, the imperfect for what was going on." },
    { point: 'fr.passe_compose', line: 'Made with avoir or être. The imperfect is for what was going on.' },
    { point: 'de.perfect', line: 'The everyday past, made with haben or sein.' },
    { point: 'el.past', line: "One of two pasts: this one for what's finished, the imperfect for what was going on." },
    { point: 'nb.past', line: 'One form for everyone.' },
    { point: 'ja.past', line: 'One form for everyone.' },
  ],
  'ru.future': [
    { point: 'pl.future', line: 'Made the same way: będę and the infinitive.' },
    { point: 'de.future', line: 'werden and the infinitive, which goes last.' },
    { point: 'th.future', line: 'จะ before the verb, which never changes.' },
  ],
  'ru.imperfective': [
    { point: 'pl.imperfective', line: 'The same pairs of verbs, used the same way.' },
    { point: 'es.imperfect', line: 'In the past, the imperfect does this job.' },
    { point: 'fr.imperfect', line: 'In the past, the imperfect does this job.' },
    { point: 'el.imperfect', line: 'In the past, the imperfect does this job.' },
  ],
  'ru.perfective': [
    { point: 'pl.perfective', line: 'The same pairs of verbs, used the same way.' },
    { point: 'es.preterite', line: 'In the past, the preterite does this job.' },
    { point: 'fr.passe_compose', line: 'In the past, the passé composé does this job.' },
    { point: 'el.past', line: 'In the past, the simple past does this job.' },
  ],
  'ru.imperative': [
    { point: 'pl.imperative', line: 'Which verb of the pair you use matters there too.' },
    { point: 'ja.te_kudasai', line: 'A polite request, made from the て form.' },
  ],
  'ru.conditional': [
    { point: 'pl.conditional', line: 'by changes with who: byłbym, byłbyś.' },
    { point: 'es.conditional', line: 'An ending on the verb, with no other word.' },
    { point: 'fr.conditional', line: 'An ending on the verb, with no other word.' },
    { point: 'de.subjunctive', line: 'würde and the infinitive, for most verbs.' },
  ],
  'ru.book.question-words': [{ point: 'th.question_words', line: 'The question word stays where the answer would go.' }],
  'ru.that': [
    { point: 'pl.that', line: 'Że, in the same place, with a comma before it too.' },
    { point: 'de.subordinate', line: 'The verb goes last after dass.' },
    { point: 'th.think_that', line: 'ว่า, in the same place as in English.' },
  ],
  'ru.because': [
    { point: 'pl.because', line: 'Bo or ponieważ, in the same place.' },
    { point: 'de.subordinate', line: 'The verb goes last after weil.' },
    { point: 'th.because', line: 'เพราะ, in the same place as in English.' },
  ],
  'ru.if': [
    { point: 'pl.if', line: "Jeśli, or gdyby for what isn't so." },
    { point: 'th.if', line: 'ถ้า, in the same place as in English.' },
    { point: 'ja.conditional', line: 'An ending on the verb says it.' },
  ],
  'ru.purpose': [
    { point: 'pl.purpose', line: 'Żeby does the same job.' },
    { point: 'el.na', line: 'να does this job, and several others.' },
  ],
  'ru.relative': [
    { point: 'pl.relative', line: 'Który changes with the noun the same way.' },
    { point: 'th.relative', line: 'ที่ for all of them, and it never changes.' },
  ],
  'ru.numbers': [
    { point: 'pl.numbers', line: 'The genitive plural after five and up too. After two, three and four it is the nominative plural.' },
    { point: 'th.classifiers', line: 'The number comes after the noun, with its classifier.' },
  ],
  'th.classifiers': [
    // The catalog has no point about Japanese counters; Counting things has them (japanese/counting.ts).
    { language: 'ja', name: 'Counters', example: 'コーヒー二杯', english: 'two coffees', line: 'The same idea: a counting word goes with the number, chosen by the kind of thing.' },
    { point: 'pl.numbers', line: "No classifiers. The noun's ending changes with the number." },
    { point: 'ru.genitive', line: "No classifiers. The noun's ending changes with the number: genitive plural after five." },
  ],
  'th.relative': [{ point: 'pl.relative', line: 'Który changes its ending with the noun, where ที่ never changes.' }],
  'th.comparison': [
    { point: 'pl.comparative', line: 'An ending on the describing word says it.' },
    { point: 'ru.comparative', line: 'An ending on the describing word says it, or более before it.' },
  ],
  'th.book.tenses': [
    { point: 'pl.past', line: "The verb's ending says when, and who." },
    { point: 'es.preterite', line: "The verb's ending says when, and who." },
    { point: 'ja.past', line: "The verb's ending says when, and never who." },
  ],
  'th.ongoing': [
    { point: 'ja.te_iru', line: 'Goes after the verb, as อยู่ does.' },
    { point: 'es.progressive', line: 'Estar goes before the verb, whose ending changes too.' },
  ],
  'th.future': [
    { point: 'es.future', line: "An ending on the verb says it, where จะ goes before a verb that doesn't change." },
    { point: 'pl.future', line: 'Będę changes with who, where จะ never changes.' },
    { point: 'ru.future', line: 'Буду changes with who, where จะ never changes.' },
  ],
  'th.want': [
    { point: 'ja.tai', line: 'An ending on the verb says it, not a word before it.' },
    { point: 'el.na', line: 'Θέλω, then να and the verb.' },
  ],
  'th.must': [
    { point: 'pl.modals', line: 'The word for "must" changes with who, where ต้อง never changes.' },
    { point: 'de.modals', line: 'The word for "must" changes with who, where ต้อง never changes.' },
  ],
  'th.if': [
    { point: 'pl.if', line: 'Jeśli, in the same place as ถ้า.' },
    { point: 'ja.conditional', line: 'An ending on the verb says it.' },
  ],
  'th.together': [{ point: 'ja.volitional', line: 'An ending on the verb makes it "let\'s".' }],
  'th.make_feel': [{ point: 'ja.causative', line: 'An ending on the verb says it: make someone do it, or let them.' }],
  'th.passive': [{ point: 'de.passive', line: 'For anything done to someone or something, unwelcome or not.' }],
  'th.particles': [{ point: 'ja.masu', line: "The verb's ending is the polite part, not a word at the end." }],
};

/** The same idea in another language: its point's page where there is one, an example, and how it differs. */
export interface Elsewhere { point?: string; language: Language; name: string; example: string; english?: string; line: string }

/** What a page says of the learner's other languages (`languages`), in the order written. */
export function elsewhere(page: string, languages: ReadonlySet<Language>): Elsewhere[] {
  return (ELSEWHERE[page] ?? []).flatMap((row): Elsewhere[] => {
    if (!('point' in row)) return languages.has(row.language) ? [row] : [];
    const { point: id, line } = row;
    const point = grammarPoint(id);
    if (!point || !languages.has(point.language)) return [];
    const example = exampleParts(point)[0];
    return example ? [{ point: id, language: point.language, name: point.name, example: example.text, ...(example.english ? { english: example.english } : {}), line }] : [];
  });
}

/** Every page with a comparison, for the test that checks its points exist. */
export const ELSEWHERE_PAGES = Object.entries(ELSEWHERE).map(([page, rows]) => ({ page, points: rows.flatMap((r) => ('point' in r ? [r.point] : [])), languages: rows.flatMap((r) => ('point' in r ? [] : [r.language])), lines: rows.map((r) => r.line) }));

/** The languages the learner has vocabulary notes in. */
export function deckLanguages(notes: Iterable<Note>): Set<Language> {
  const found = new Set<Language>();
  for (const note of notes) {
    const language = isOmnilanguage(note) ? speechLangFor(note)?.split('-')[0] : undefined;
    if (language) found.add(language as Language);
  }
  return found;
}
