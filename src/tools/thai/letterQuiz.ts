import { pickOther } from '../random';
import { CONSONANTS, VOWELS, type Consonant, type Vowel } from './letters';

/*
 * The two questions that say which letter is which, asked both ways: a letter to its sound, and
 * its name (a vowel's sound and a word that has it) back to the letter. Reading the script's
 * Letters exercise picks from four; the letter skill cards (skills.ts) ask the same questions to
 * recall. Pure; nothing is scheduled or saved here.
 */

export type LetterKind = 'sound' | 'name';

export type LetterQuestion =
  | { kind: LetterKind; consonant: Consonant; vowel?: undefined }
  | { kind: LetterKind; vowel: Vowel; consonant?: undefined };

/** A consonant's sound at the start of a syllable, said for the one with none (อ). */
export const startSound = (c: Consonant): string => c.initial || 'silent';

/** The letter or vowel a question is about, as written. */
export const questionLetter = (q: LetterQuestion): string => q.consonant?.letter ?? q.vowel!.shown;

/** The right answer, as a choice shows it. */
export const letterAnswer = (q: LetterQuestion): string =>
  q.kind === 'name' ? questionLetter(q) : q.consonant ? startSound(q.consonant) : q.vowel!.sound;

/**
 * What a name question gives instead of the letter, and what's read aloud with it. Never the example
 * word in Thai, which has the letter in it. A vowel's example is romanized, which is what tells ไ from ใ.
 */
export const namePrompt = (q: LetterQuestion): { title: string; sub: string; say: string } =>
  q.consonant
    ? { title: q.consonant.name, sub: q.consonant.meaning, say: q.consonant.say }
    : { title: q.vowel!.sound, sub: `as in ${q.vowel!.example.roman}, ${q.vowel!.example.meaning}`, say: q.vowel!.example.text };

export const askSound = (q: Pick<LetterQuestion, 'consonant'>): string => (q.consonant ? 'Which sound at the start?' : 'Which sound?');
export const askName = (q: Pick<LetterQuestion, 'consonant'>): string => (q.consonant ? 'Which letter?' : 'Which vowel?');

/** Shapes that are easy to take for each other: a name question's wrong choices come from these first. */
const LOOKALIKES = [
  'กถภ', 'ฎฏ', 'ขฃชซ', 'คฅศดต', 'ฆมน', 'พฟฝผฬ', 'บปษ', 'ณญฌฒ', 'ฑทฒ', 'จฉ', 'อฮ', 'ลส', 'ธรฐ', 'ยผ', 'งจว', 'หท',
];
const VOWEL_LOOKALIKES = [['ไก', 'ใก', 'โก'], ['เก', 'แก', 'เกะ', 'แกะ'], ['กิ', 'กี', 'กึ', 'กือ'], ['กุ', 'กู'], ['กะ', 'กา', 'กำ'], ['เกาะ', 'เกา', 'กอ', 'เกอ'], ['กัว', 'เกีย', 'เกือ']];

export const CHOICE_COUNT = 4;

function shuffled<T>(items: T[], random: () => number): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Four choices, the right one among them, in a random order. A name question offers look-alikes, then
 * letters with the same sound, then any; a sound question the look-alikes' sounds, then any. No two
 * choices read the same.
 */
export function letterChoices(q: LetterQuestion, random: () => number = Math.random): string[] {
  const right = letterAnswer(q);
  const letter = questionLetter(q);
  const consonant = !!q.consonant;
  const all: LetterQuestion[] = consonant
    ? CONSONANTS.map((c) => ({ kind: q.kind, consonant: c }))
    : VOWELS.map((v) => ({ kind: q.kind, vowel: v }));
  const groups = consonant ? LOOKALIKES.map((g) => [...g]) : VOWEL_LOOKALIKES;
  const alike = new Set(groups.filter((g) => g.includes(letter)).flat());
  const sound = (x: LetterQuestion) => (x.consonant ? startSound(x.consonant) : x.vowel!.sound);
  const tiers = [
    all.filter((x) => alike.has(questionLetter(x))),
    q.kind === 'name' ? all.filter((x) => sound(x) === sound(q)) : [],
    all,
  ];
  const wrong: string[] = [];
  for (const tier of tiers) {
    for (const x of shuffled(tier, random)) {
      const label = letterAnswer(x);
      if (wrong.length < CHOICE_COUNT - 1 && label !== right && !wrong.includes(label)) wrong.push(label);
    }
  }
  return shuffled([right, ...wrong], random);
}

/** Every question the exercise asks: each consonant and vowel, both ways. */
export const LETTER_QUESTIONS: LetterQuestion[] = (['sound', 'name'] as const).flatMap((kind) => [
  ...CONSONANTS.map((consonant): LetterQuestion => ({ kind, consonant })),
  ...VOWELS.map((vowel): LetterQuestion => ({ kind, vowel })),
]);

export const letterKey = (q: LetterQuestion): string => `${q.kind}|${questionLetter(q)}`;

export const randomLetterQuestion = (previous?: number, random: () => number = Math.random): number =>
  pickOther(LETTER_QUESTIONS.length, previous, random);

/** How many letters later a letter's name is asked, so the card before doesn't give it away. */
const NAME_LAG = 8;

/**
 * The order the skill cards are added in, which is the order they're learned: the rare consonants
 * first, then the rest, then the vowels, each letter's name a few letters after its sound.
 */
export function letterCardOrder(): LetterQuestion[] {
  const consonants = [...CONSONANTS.filter((c) => c.rarity), ...CONSONANTS.filter((c) => !c.rarity)];
  const subjects: LetterQuestion[] = [
    ...consonants.map((consonant): LetterQuestion => ({ kind: 'sound', consonant })),
    ...VOWELS.map((vowel): LetterQuestion => ({ kind: 'sound', vowel })),
  ];
  const out: LetterQuestion[] = [];
  for (let i = 0; i < subjects.length + NAME_LAG; i++) {
    if (i < subjects.length) out.push(subjects[i]);
    if (i >= NAME_LAG) out.push({ ...subjects[i - NAME_LAG], kind: 'name' });
  }
  return out;
}
