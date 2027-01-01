import { describe, expect, it } from 'vitest';
import { skillCardOf, skillDrafts, skillFrontKey } from '../../../src/tools/skills';
import { CONSONANTS, VOWELS } from '../../../src/tools/thai/letters';
import { CHOICE_COUNT, LETTER_QUESTIONS, letterAnswer, letterCardOrder, letterChoices, letterKey, namePrompt, questionLetter } from '../../../src/tools/thai/letterQuiz';

const letters = CONSONANTS.length + VOWELS.length;

describe('the Letters questions', () => {
  it('asks every consonant and vowel both ways, in the exercise and in the cards', () => {
    for (const list of [LETTER_QUESTIONS, letterCardOrder()]) {
      expect(new Set(list.map(letterKey)).size).toBe(letters * 2);
      expect(list).toHaveLength(letters * 2);
    }
  });

  it('offers four different choices with the right one among them', () => {
    let seed = 7;
    const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    for (let round = 0; round < 20; round++) {
      for (const q of LETTER_QUESTIONS) {
        const choices = letterChoices(q, random);
        expect(new Set(choices).size, letterKey(q)).toBe(CHOICE_COUNT);
        expect(choices, letterKey(q)).toContain(letterAnswer(q));
      }
    }
  });

  it('puts look-alikes beside the letter a name asks for', () => {
    const dtor = LETTER_QUESTIONS.find((q) => letterKey(q) === 'name|ฏ')!;
    expect(letterChoices(dtor)).toContain('ฎ');
  });

  it('never shows the letter in the name it asks from, and tells every name apart', () => {
    const named = LETTER_QUESTIONS.filter((q) => q.kind === 'name');
    for (const q of named) {
      const { title, sub } = namePrompt(q);
      expect(`${title} ${sub}`).not.toContain(questionLetter(q));
    }
    expect(new Set(named.map((q) => JSON.stringify([namePrompt(q).title, namePrompt(q).sub]))).size).toBe(named.length);
  });

  it('brings the rare letters first, and a name some cards after its sound', () => {
    const order = letterCardOrder();
    expect(order[0].consonant?.rarity).toBeDefined();
    const at = (key: string) => order.findIndex((q) => letterKey(q) === key);
    for (const q of order.filter((x) => x.kind === 'sound')) {
      expect(at(`name|${questionLetter(q)}`) - at(`sound|${questionLetter(q)}`)).toBeGreaterThan(4);
    }
  });
});

describe('the letter skill cards', () => {
  const drafts = skillDrafts('th', 'Thai', ['letters']);

  it('are not taken for the class and length cards of the same letters, or for each other', () => {
    const keys = skillDrafts('th', 'Thai', ['consonants', 'vowels', 'letters']).map((d) => skillFrontKey(d.fields.Front));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('are drawn natively, and say a name on the front only where the name is what is asked', () => {
    const cards = drafts.map((d, i) => skillCardOf({ id: String(i), deck: 'Thai::Skills', model: 'Basic', fields: d.fields, tags: d.tags })!);
    const order = letterCardOrder();
    cards.forEach((card, i) => {
      expect(Boolean(card.front.speak), letterKey(order[i])).toBe(order[i].kind === 'name');
      expect(card.back.speak).toBeTruthy();
    });
  });
});
