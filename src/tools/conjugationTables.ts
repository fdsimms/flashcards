import { grammarPointForForms } from '../core/grammar';
import type { Language } from '../reader/api';
import { CASE_LADDERS } from './caseCards';
import { withNoun } from './adjectiveRows';
import { alsoSaid, formLead, spokenPerson } from './formAsk';
import { isAdjectives, isCaseForm, isPhrases, pl, sg } from './lessonKeys';
import { phraseBase } from './phraseGroups';
import type { Asked } from './tenseCards';
import { madeForms, tenseGroups, type ModelVerb, type VerbGroup } from './verbGroups';
import { modelVerb, shapeLabels, tableShape, type TableShape, type TableVerb } from './verbTables';
import type { Teaching } from './verbTeaching';

/**
 * A verb group's lesson: its rule, one of its verbs whole beside the verbs of groups known already, then the practice
 * (ConjugationPractice.tsx): one of the deck's verbs of the group filled in, and its forms typed in mixed order with those of the
 * groups before it, until each is right. No card asks for a form of the group before that (verbTeaching.ts), and one new group
 * of verbs and one of nouns or adjectives come a day (tableHolds.ts). Practice only: nothing here rates a card or writes one.
 *
 * A noun's lesson is the same on one case, and an adjective's on a few forms of its own (adjectiveRows.ts). One on articles or on
 * adjectives with their nouns is practiced with phrases (phraseLessons.ts). What their tables show is in lessonTable.ts.
 */

/** The groups known already whose verbs stand beside the new one. */
const BESIDE = 2;
export const MIXED_PROMPTS = 6;
/** Verbs filled in, by how many forms each has: a tense of one form takes a few verbs to be worth a screen. */
export const fillCount = (labels: number): number => (labels === 1 ? 4 : labels < 4 ? 2 : 1);
/** Verbs of the new group shown for a tense of one form, whose table has a row for each. */
export const SHOWN_OF_ONE = 3;

export interface GroupLesson {
  tense: string;
  group: VerbGroup;
  shape: TableShape;
  /** A verb of each group it's compared with (`besideGroups`), in the order they were taught. */
  beside: readonly TableVerb[];
  besideGroups: readonly VerbGroup[];
  /** The group's own: one verb, or a few for a tense of one form. None for articles and adjectives, whose table is their rung's (phraseGroups.ts). */
  shown: readonly TableVerb[];
  /** The cases a noun's or a phrase's table has, this lesson's last. */
  cases?: readonly string[];
  /** What the shown verbs' forms would be without the change the group is about ("penso"), to pick it out. */
  plain?: readonly Readonly<Record<string, readonly string[]>>[];
  /** The deck's verbs the learner fills in, then the whole group's. */
  fill: readonly TableVerb[];
  verbs: readonly TableVerb[];
  /** The deck's verbs of each group practiced already, mixed in. */
  known: readonly (readonly TableVerb[])[];
}

const sharedEnd = (a: string, b: string, most: number): number => {
  let n = 0;
  while (n < most && n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++;
  return n;
};

/** The lesson of one of a tense's groups, or undefined with none of the deck's studied verbs in it. */
export function groupLesson(t: Teaching, tense: string, group: VerbGroup): GroupLesson | undefined {
  const { language } = t;
  const shape = tableShape(language, tense);
  const verbs = t.groupsIn(tense).find((g) => g.group === group)?.verbs;
  if (!shape || !verbs) return undefined;
  const known = t.groupsIn(tense).filter((g) => g.group !== group && t.isDone(tense, g.group)).map((g) => g.verbs);
  if (isPhrases(tense)) {
    const before = tenseGroups(language, tense).filter((g) => g !== group && t.isDone(tense, g)).map((g) => g.id);
    return { tense, group, shape, beside: [], besideGroups: [], shown: [], fill: verbs.slice(0, fillCount(1)), verbs, known, cases: [phraseBase(language), ...before, group.id] };
  }
  const labels = shapeLabels(shape);
  const taught = tenseGroups(language, tense).filter((g) => g !== group && t.isDone(tense, g));
  // Of the plain groups, the one the verb would be in without its change: the most forms of its own are the ones it makes.
  const baseOf = (m: ModelVerb): VerbGroup | undefined => {
    if (!group.change) return undefined;
    const own = madeForms(language, tense, group, m);
    // Of one form, which it changes, the ending is all there is to go by: budynku ends as telefonu does.
    const alike = labels.length === 1 ? (a = '', b = '') => sharedEnd(a, b, a.length) : (a?: string, b?: string) => Number(a === b);
    const same = (g: VerbGroup) => { const made = madeForms(language, tense, g, m); return Object.keys(made).length ? labels.reduce((n, l) => n + alike(made[l]?.[0], own[l]?.[0]), 0) : -1; };
    return tenseGroups(language, tense).filter((g) => !g.change).map((g) => ({ g, n: same(g) })).reduce<{ g?: VerbGroup; n: number }>((best, x) => (x.n > best.n ? x : best), { n: -1 }).g;
  };

  // The verb shown is never one filled in. Among the rest, one whose base is known, then one that ends like the verb filled in.
  let fill = verbs.slice(0, fillCount(labels.length));
  const filled = new Set(fill.map((v) => v.entry));
  const free = group.models.map((m, index) => ({ m, index, base: baseOf(m) })).filter(({ m }) => !filled.has(m.entry));
  const rank = (o: (typeof free)[number]) => (o.base && taught.includes(o.base) ? 10 : 0) + sharedEnd(o.m.entry, fill[0].entry, 2);
  const [first = { m: group.models[0], index: 0, base: baseOf(group.models[0]) }, ...others] = free.sort((a, b) => rank(b) - rank(a) || a.index - b.index);
  if (filled.has(first.m.entry)) fill = fill.filter((v) => v.entry !== first.m.entry);
  const shown = labels.length === 1 ? [first, ...others].slice(0, SHOWN_OF_ONE) : [first];
  const cases = isCaseForm(tense) ? casesKnown(t, tense) : undefined;
  // A language's first case is a list (lessonTable.ts), which has room for every kind known.
  const compared = group.change ? taught.filter((g) => g === first.base) : taught.filter((g) => !g.change).slice(0, cases?.length === 1 ? undefined : BESIDE);
  return {
    tense, group, shape, fill, verbs,
    besideGroups: compared,
    beside: compared.map((g) => modelVerb(language, tense, g, 0)),
    shown: shown.map(({ index }) => modelVerb(language, tense, group, index)),
    // A noun's form has the ending picked out with the change (`nounPart`).
    ...(cases ? { cases } : group.change ? { plain: shown.map(({ m, base }) => (base ? madeForms(language, tense, base, m) : {})) } : {}),
    known,
  };
}

/** The cases with a lesson practiced in a noun lesson's number, in the order they're taught, then its own. */
function casesKnown({ language, isDone }: Teaching, tense: string): string[] {
  const number = tense.endsWith('plural') ? pl : sg;
  const ladder = CASE_LADDERS[language] ?? [];
  const known = ladder.filter((kase) => number(kase) !== tense && tenseGroups(language, number(kase)).some((g) => isDone(number(kase), g)));
  return [...known, ...ladder.filter((kase) => number(kase) === tense)];
}

/** The section of a page that its card shows under the rule. */
const AFTER_RULE = '## Also used after';

/**
 * What a card shows of a page: its first paragraph and the examples right under it (`text`, over the rule), and its
 * "Also used after" section (`after`, under the rule).
 */
function lessonParts(explanation: string): { text: string; after?: string } {
  const [first, ...rest] = explanation.split('\n\n');
  let examples = 0;
  while (rest[examples]?.startsWith('> ')) examples++;
  const start = rest.indexOf(AFTER_RULE);
  const next = rest.findIndex((block, i) => i > start && block.startsWith('## '));
  const after = start < 0 ? undefined : rest.slice(start, next < 0 ? undefined : next).join('\n\n');
  return { text: [first, ...rest.slice(0, examples)].join('\n\n'), ...(after ? { after } : {}) };
}

/** Tenses whose grammar page opens with how they're made, which the group's own rule says. */
const SAID_BY_RULE = new Set(['es|future', 'es|imperative', 'fr|imperative', 'ru|past', 'el|perfect', 'el|pluperfect', 'nb|present', 'nb|imperative', 'ja|past']);

/** The rung whose lessons say what each case is for: the first of German's. In the other languages the nouns' lessons have said it. */
const FIRST_RUNG = 'phrases definite';

/** Said before the first kind of adjective, since its page opens with the endings themselves. Japanese's rules need nothing before them. */
const ADJECTIVE_USE: Partial<Record<Language, { text: string; page: string }>> = {
  nb: { text: 'An adjective changes with the noun it describes: **et stort hus** is "a big house".', page: 'nb.adjectives' },
};

/** What a tense or a case is for, said over its first group's rule: how its grammar page opens (grammar_points.json). The page's endings are all the groups' at once. */
export function tenseUse(lesson: Pick<GroupLesson, 'tense' | 'group'>, language: Language): { text: string; after?: string; page: string } | undefined {
  const { tense, group } = lesson;
  const eachCase = language === 'de' && tense === FIRST_RUNG;
  if ((!eachCase && tenseGroups(language, tense)[0] !== group) || SAID_BY_RULE.has(`${language}|${tense}`)) return undefined;
  if (isAdjectives(tense)) return ADJECTIVE_USE[language];
  if ((isPhrases(tense) && !eachCase) || (isCaseForm(tense) && !tense.endsWith('singular'))) return undefined;
  const point = grammarPointForForms(language, eachCase ? group.id : tense.split(' · ')[0]);
  return point && { ...lessonParts(point.explanation), page: point.id };
}

/** The group whose lesson a card opens again: the last one practiced, before those that only change some forms of it. */
export function lastTaught(t: Teaching, tense: string): VerbGroup | undefined {
  const done = t.groupsIn(tense).map((g) => g.group).filter((g) => t.isDone(tense, g));
  return done.filter((g) => !g.change).at(-1) ?? done.at(-1);
}

// ==== What's picked out in a form ====

/** A part of a form, from `start` up to `end`. */
export interface Part { start: number; end: number }
export const NOTHING: Part = { start: 0, end: 0 };
/** Without the stress a Greek or a Spanish form may have moved, letter for letter. */
const unstressed = (text: string): string => [...text].map((ch) => ch.normalize('NFD').replace(/\u0301/g, '').normalize('NFC')).join('').toLocaleLowerCase();

/** The longest run of letters in every form, which is what a verb's forms are built on. */
function sharedLetters(forms: readonly string[]): string {
  const [first = '', ...rest] = [...forms].sort((a, b) => a.length - b.length);
  for (let length = first.length; length > 0; length--) {
    for (let from = 0; from + length <= first.length; from++) {
      const run = first.slice(from, from + length);
      if (rest.every((f) => f.includes(run))) return run;
    }
  }
  return '';
}

/** What the rule says to take off the verb ("Take off -ar", "Take off -er or -ir"), so the endings picked out are the ones it adds. */
const takenOff = (rule: string): string[] => (/[Tt]ake off (?:only |the whole |the )?(-?\p{L}+(?:(?:, | or )-?\p{L}+)*)/u.exec(rule)?.[1] ?? '').split(/, | or /).map((x) => x.replace('-', '')).filter(Boolean);
/** The verb without what the rule takes off, or without a Japanese verb's last kana, which is what its forms are made from. */
function stemOf(entry: string, group: Pick<VerbGroup, 'rule'> | undefined): string | undefined {
  const japanese = /(?:する|\p{Script=Hiragana})$/u.exec(entry)?.[0];
  const off = japanese ?? (group && takenOff(group.rule).find((x) => entry.endsWith(x)));
  return off ? unstressed(entry.slice(0, entry.length - off.length)) : undefined;
}

/** The ending of a form in its verb's table: what its group's rule adds, or else what comes after the letters all its forms and the verb share. */
export function endingPart(verb: Pick<TableVerb, 'entry' | 'cells'>, label: string, group?: Pick<VerbGroup, 'rule'>): Part {
  const forms = Object.values(verb.cells).map((a) => unstressed(a[0]));
  const form = unstressed(verb.cells[label]?.[0] ?? '');
  const stem = stemOf(verb.entry, group);
  if (stem !== undefined && forms.every((f) => f.startsWith(stem))) return { start: stem.length, end: form.length };
  const run = forms.length > 1 ? sharedLetters(forms) : '';
  if (!run) return NOTHING;
  const at = form.indexOf(run);
  // Буду читать: only the word before the verb changes.
  if (at > 0 && at + run.length === form.length) return { start: 0, end: form.slice(0, at).trimEnd().length };
  let start = at + run.length;
  // Έγραψα is γρα and ψα: the letters its forms share go on past the ones the verb has.
  const entry = unstressed(verb.entry);
  let same = 0;
  while (at + same < start && same < entry.length && entry[same] === form[at + same]) same++;
  if (same > 0) start = at + same;
  // Not the part of a separable verb that comes after it ("kaufe ein").
  const space = form.indexOf(' ', start);
  return { start, end: space < 0 ? form.length : space };
}

/** What a group's change makes of a form: "ie" in pienso, beside penso. Nothing where the form is the plain one. */
export function changedPart(form: string, plain: string | undefined): Part {
  if (!plain || form === plain) return NOTHING;
  let start = 0;
  while (start < form.length && start < plain.length && form[start] === plain[start]) start++;
  let end = form.length;
  while (end > start && plain.length - (form.length - end) > start && form[end - 1] === plain[plain.length - (form.length - end) - 1]) end--;
  // Only an i went in, but it's ie that e turned into. And where a letter went, it's what's left after it that's the ending (tanzt).
  if (/^[iu]$/.test(form.slice(start, end)) && form[end] === 'e' && plain[start] === 'e') return { start, end: end + 1 };
  return end > start ? { start, end } : start < form.length ? { start, end: form.length } : { start: Math.max(0, start - 1), end: start };
}

/** The end of a form from where it stops being `word`, or from where `ending` starts where that's sooner: papier|u, wind|owi. Nothing in the word itself. */
export function changedFrom(word: string, form: string, ending?: string): Part {
  // Only Greek's and Russian's marks are stress: Polish ó is another letter than o (szkoła, szkół).
  const plain = (text: string) => text.replace(/[\u0370-\u04ff\u1f00-\u1fff]\u0301?/g, unstressed).toLocaleLowerCase();
  const [was, is] = [plain(word), plain(form)];
  if (was === is) return NOTHING;
  let start = 0;
  while (start < was.length && start < is.length && was[start] === is[start]) start++;
  const added = plain((ending ?? '').replace('-', ''));
  if (added && is.endsWith(added)) start = Math.min(start, is.length - added.length);
  return start < form.length ? { start, end: form.length } : NOTHING;
}

/** The part of a one-form tense's form that every verb of the group has: -ado in hablado. */
function groupEnding(language: Language, tense: string, group: VerbGroup, form: string): Part {
  const forms = group.models.map((m) => Object.values(madeForms(language, tense, group, m))[0]?.[0] ?? '');
  const length = forms.reduce((n, f) => sharedEnd(f, forms[0], n), forms[0].length);
  // All of a word is no ending: czytaj, słuchaj share aj, but myj and żyj would be one form and nothing else.
  return length > 0 && length < form.length && form.endsWith(forms[0].slice(forms[0].length - length)) ? { start: form.length - length, end: form.length } : NOTHING;
}

/** What an adjective's form adds to the word: "t" in stort, くない in 高くない. Only the -e is picked out in åpne and gamle. */
function adjectivePart(language: Language, word: string, form: string): Part {
  const part = changedFrom(word, form);
  return language === 'nb' && part.end > part.start && form.endsWith('e') ? { start: form.length - 1, end: form.length } : part;
}

/** What to pick out in the `index`th verb beside it: its own ending, or nothing where only the change matters. */
export function besidePart(language: Language, { tense, beside, besideGroups, cases, plain }: GroupLesson, index: number, label: string): Part {
  if (isAdjectives(tense)) return adjectivePart(language, beside[index].entry, beside[index].cells[label]?.[0] ?? '');
  if (cases) return changedFrom(beside[index].entry, beside[index].cells[label]?.[0] ?? '', besideGroups[index].ending);
  return plain ? NOTHING : endingPart(beside[index], label, besideGroups[index]);
}

/** What to pick out in the `index`th verb a lesson shows. */
export function shownPart(language: Language, lesson: GroupLesson, index: number, label: string): Part {
  const verb = lesson.shown[index];
  const form = verb.cells[label]?.[0] ?? '';
  if (isAdjectives(lesson.tense)) return adjectivePart(language, verb.entry, form);
  if (lesson.cases) return changedFrom(verb.entry, form, lesson.group.ending);
  if (lesson.plain && Object.keys(lesson.plain[index]).length) return changedPart(form, lesson.plain[index][label]?.[0]);
  const part = endingPart(verb, label, lesson.group);
  return part.end > part.start || shapeLabels(lesson.shape).length > 1 ? part : groupEnding(language, lesson.tense, lesson.group, form);
}

// ==== Practice ====

/** One screen of the practice's first part: a verb's table to fill in, or for a tense of one form, a row for each verb. */
export interface FillPage {
  /** The verb every row is of, over the table. None where each row has its own. */
  verb?: TableVerb;
  columns: readonly string[];
  rows: readonly { head: string; sub?: string; cells: readonly { key: string; verb: TableVerb; label: string }[] }[];
}
export function fillPages({ shape, fill }: Pick<GroupLesson, 'shape' | 'fill'>): FillPage[] {
  const cell = (verb: TableVerb, label: string) => ({ key: cellKey(verb, label), verb, label });
  const labels = shapeLabels(shape);
  if (labels.length === 1) return [{ columns: [], rows: fill.map((verb) => ({ head: verb.entry, ...(verb.meaning ? { sub: verb.meaning } : {}), cells: [cell(verb, labels[0])] })) }];
  return fill.map((verb) => ({ verb, columns: shape.columns, rows: shape.rows.filter((row) => !row.given).map((row) => ({ head: row.person, cells: row.labels.map((label) => cell(verb, label)) })) }));
}

/** What a cell is checked against (`checkTense`), so a table takes the same answers as the tense's card. */
export function cellAsk(language: Language, tense: string, verb: TableVerb, label: string): Asked {
  const answers = [...verb.cells[label], ...alsoSaid(language, tense, label, verb.entry), ...withNoun(tense, label, verb.cells[label])];
  const lead = formLead(language, tense);
  const cells = isCaseForm(tense) ? verb.forms.map((f) => [f.key, f.answers] as const) : Object.entries(verb.cells);
  return {
    answers,
    // The verb's other cells, the noun's other cases or the phrase's, so typing one is called wrong, never almost: kobieta is no slip for kobietą.
    otherForms: verb.phrase ? [...verb.phrase.others] : cells.flatMap(([name, forms]) => forms.filter((text) => !answers.includes(text)).map((text) => ({ text, name }))),
    person: verb.phrase?.kase ?? spokenPerson(label),
    entry: verb.entry,
    ...(lead ? { lead } : {}),
  };
}

export interface MixedPrompt {
  verb: TableVerb;
  label: string;
  /** Who it's said by; empty for a tense of one form. */
  person: string;
  asked: Asked;
}

/** A cell of a verb's table, as `mixedPrompts` is told which were missed while filling it in. */
export const cellKey = (verb: TableVerb, label: string): string => `${verb.noteId}|${label}`;

function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/**
 * The forms to type once the table is filled in, in no order: `count` of them, half of the new group and half of the groups
 * known already, so telling them apart is part of it. A cell missed or left empty in the table is always one, even past `count`.
 */
export function mixedPrompts(language: Language, lesson: GroupLesson, missed: ReadonlySet<string> = new Set(), random: () => number = Math.random, count = MIXED_PROMPTS): MixedPrompt[] {
  const { shape, tense } = lesson;
  const promptsOf = (verbs: readonly TableVerb[]): MixedPrompt[] => shuffled(verbs.flatMap((verb) => shape.rows.filter((row) => !row.given).flatMap((row) => row.labels.map((label, i) => ({
    verb, label,
    person: shape.columns.length ? `${row.person} (${shape.columns[i].toLowerCase()})` : row.person,
    asked: cellAsk(language, tense, verb, label),
  })))), random);
  const chosen: MixedPrompt[] = [];
  /** `most` of `prompts`, a verb not asked yet before one that was. */
  const take = (prompts: readonly MixedPrompt[], most: number) => {
    const left = prompts.filter((p) => !chosen.includes(p));
    for (let n = 0; n < most && left.length; n++) {
      const asked = (p: MixedPrompt) => chosen.filter((c) => c.verb.noteId === p.verb.noteId).length;
      const next = left.reduce((best, p) => (asked(p) < asked(best) ? p : best), left[0]);
      left.splice(left.indexOf(next), 1);
      chosen.push(next);
    }
  };
  const fresh = promptsOf(lesson.verbs);
  const must = fresh.filter((p) => missed.has(cellKey(p.verb, p.label)));
  take(must, must.length);
  // A verb from each group in turn, so -er isn't lost behind every -ar verb in the deck.
  const known = shuffled(lesson.known.map(promptsOf), random);
  const half = Math.min(known.reduce((n, g) => n + g.length, 0), Math.floor(count / 2));
  take(fresh.filter((p) => !must.includes(p)), count - half - must.length);
  const all = count - chosen.length;
  for (let n = 0; n < all && n < half; n++) take(known[n % known.length], 1);
  return shuffled(chosen, random);
}

/** The mixed forms still to type, after the first was answered: one not typed right comes back after the others. */
export const afterMixed = <T,>(queue: readonly T[], right: boolean): T[] =>
  right ? queue.slice(1) : [...queue.slice(1), ...queue.slice(0, 1)];
