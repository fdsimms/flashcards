import { describe, expect, it } from 'vitest';
import { englishNounOf, englishNounTagOf, nounPhrase, type EnglishNoun, type NounNumber } from '../../src/tools/englishNouns';
import { FRAMES, fillersFor, frameSaying, frameView, type FrameCategory, type FrameFiller } from '../../src/tools/frames';

const word = (meaning: string, category: FrameCategory, noun?: EnglishNoun): FrameFiller => ({ id: meaning, text: 'x', meaning, categories: [category], ...(noun ? { noun } : {}) });
/** The English of a frame with a word, or null when the frame doesn't take it. */
const english = (frame: string, w: FrameFiller): string | null =>
  fillersFor([w], frameSaying('th', frame)!).length ? frameView('th', { frame, filler: w })!.english : null;

describe('a noun in an English sentence', () => {
  it('is left out until its note says what kind of noun it is', () => {
    for (const frame of ['do-you-have', 'where-is', 'i-have-a']) expect(english(frame, word('book', 'thing'))).toBeNull();
  });

  it.each([
    ['do-you-have', word('book', 'thing', 'count'), 'Do you have any books?'],
    ['do-you-have', word('paper', 'thing', 'mass'), 'Do you have any paper?'],
    ['i-have-a', word('umbrella', 'thing', 'count'), 'I have an umbrella.'],
    ['i-have-a', word('paper', 'thing', 'mass'), null],
    ['i-have-a', word('socks', 'thing', 'plural'), null],
    ['on-the-table', word('socks', 'thing', 'plural'), null],
    ['i-am-a', word('older sister', 'person', 'count'), "I'm an older sister."],
    ['i-am-a', word('family', 'person', 'group'), null],
    ['i-am-a', word('siblings', 'person', 'plural'), null],
    ['i-have-a', word('family', 'person', 'group'), 'I have a family.'],
    ['visit', word('doctor', 'person', 'count'), "I'm going to see the doctor."],
    ['miss', word('siblings', 'person', 'plural'), 'I miss my siblings.'],
    ['miss', word('mother', 'person', 'count'), 'I miss my mother.'],
    ['what-kinds', word('knife', 'thing', 'count'), 'What kinds of knives do you have?'],
    ['like', word('book', 'thing', 'count'), 'I like books.'],
    ['makes-me-happy', word('banana', 'food', 'count'), 'Bananas make me happy.'],
    ['makes-me-happy', word('flowers', 'thing', 'plural'), 'Flowers make me happy.'],
    ['makes-me-happy', word('rice', 'food', 'mass'), 'Rice makes me happy.'],
    ['like', word('banana', 'food', 'count'), 'I like bananas.'],
    ['like', word('rice', 'food', 'mass'), 'I like rice.'],
    ['favorite', word('banana', 'food', 'count'), 'The banana is my favorite.'],
    ['need', word('a table', 'thing', 'count'), 'I want the table.'],
    ['i-have-a', word('an umbrella', 'thing', 'count'), 'I have an umbrella.'],
    ['i-am-a', word('teacher (male)', 'person', 'count'), "I'm a teacher."],
    ['is-it', word('orange (color)', 'quality'), 'Is it orange?'],
    ['work-at', word('office', 'place', 'count'), 'I work at an office.'],
    ['where-is', word('Bangkok', 'place', 'name'), 'Where is Bangkok?'],
    ['last', word('week', 'time', 'count'), 'Last week.'],
    ['since', word('week', 'time', 'count'), 'Since last week.'],
    ['since', word('Monday', 'time', 'name'), 'Since Monday.'],
  ] as const)('%s: %o', (frame, w, expected) => {
    expect(english(frame, w)).toBe(expected);
  });

  it('says "a" after "This is" for one of a thing, and after "my favorite" never', () => {
    const ru = (frame: string, w: FrameFiller) => frameView('ru', { frame, filler: { ...w, gender: 'f' } })!.english;
    expect(ru('this-is', word('umbrella', 'thing', 'count'))).toBe('This is an umbrella.');
    expect(ru('its-not-the', word('book', 'thing', 'count'))).toBe('This is not a book.');
    expect(ru('this-is', word('water', 'food', 'mass'))).toBe('This is water.');
    expect(ru('this-is', word('Moscow', 'place', 'name'))).toBe('This is Moscow.');
    expect(ru('this-is-my', word('sister', 'person', 'count'))).toBe('This is my sister.');
    expect(ru('favorite', word('song', 'thing', 'count'))).toBe('This is my favorite song.');
    expect(ru('i-have-no', { ...word('book', 'thing', 'count'), forms: { 'genitive · singular': { text: 'книги' } } })).toBe("I don't have a book.");
    // Only a plural in English, so "this" and "my favorite" can't stand before it.
    expect(fillersFor([{ ...word('clothes', 'thing', 'plural'), gender: 'f' }], frameSaying('ru', 'favorite')!)).toEqual([]);
  });

  it("leaves pants out of a sentence that goes on with \"that's\"", () => {
    const fits = (w: FrameFiller) => fillersFor([{ ...w, gender: 'm' }], frameSaying('fr', 'looking-for')!).length === 1;
    expect(fits(word('pants', 'thing', 'plural'))).toBe(false);
    expect(fits(word('key', 'thing', 'count'))).toBe(true);
  });

  it('leaves a country or a city out where only a shop, a station or a thing makes sense', () => {
    const japan = word('Japan', 'place', 'name');
    for (const frame of ['opens', 'closes', 'looking-for', 'that-i-like', 'how-long']) {
      expect(english(frame, japan), frame).toBeNull();
      expect(english(frame, word('bank', 'place', 'count')), frame).toContain('bank');
    }
    expect(english('go-to', japan)).toBe('I want to go to Japan.');
    expect(english('im-from', japan)).toBe("I'm from Japan.");
  });

  it("never says \"a\" before a vowel, or an article with no word after it, in any of the app's frames", () => {
    const meanings: [string, EnglishNoun][] = [['apple', 'count'], ['water', 'mass'], ['pants', 'plural'], ['family', 'group'], ['Osaka', 'name']];
    for (const f of FRAMES) for (const category of f.slot) for (const [meaning, noun] of meanings) {
      const said = frameSaying('th', f.id) && english(f.id, word(meaning, category, noun));
      if (said) expect(said, f.id).not.toMatch(/\ba [aeio]|\b(a|the|any) (the|a|an|any)\b|\ba (water|pants|Osaka)\b/i);
    }
  });
});

describe('calling someone', () => {
  it('leaves a noun that is only ever plural as it is', () => {
    expect(nounPhrase('Thank you, {}!', 'parents', 'plural', true, 'either')).toBe('parents');
    expect(nounPhrase('Thank you, {}!', 'doctor', 'count', true, 'either')).toBe('doctor');
  });

  it('are the learner\'s own when they are friends or a boss, as family is', () => {
    const who = (template: string, noun: string, kind: EnglishNoun = 'count') => nounPhrase(template, noun, kind, true, 'either');
    expect(['friend', 'boyfriend', 'boss', 'older sister', 'grandchild', 'mother-in-law'].map((n) => who('I miss {}.', n))).toEqual(['my friend', 'my boyfriend', 'my boss', 'my older sister', 'my grandchild', 'my mother-in-law']);
    expect(['waiter', 'teacher', 'police officer'].map((n) => who('I trust {}.', n))).toEqual(['the waiter', 'the teacher', 'the police officer']);
    expect(who("He's proud of {}.", 'wife')).toBe('his wife');
    expect(who("I'm a {}.", 'friend')).toBe('a friend');
  });

  it('are left out when their word is only for calling someone', () => {
    expect(['sir', 'madam', 'you'].map((n) => nounPhrase('I miss {}.', n, 'count', true, 'either'))).toEqual([undefined, undefined, undefined]);
    expect(['sir', 'you'].map((n) => nounPhrase('Thank you, {}!', n, 'count', true, 'either'))).toEqual(['sir', undefined]);
  });
});

describe('where someone is from', () => {
  const said = (template: string, noun: string, kind: EnglishNoun) => nounPhrase(template, noun, kind, true, 'one');

  it('is a country or a city, asked or said, never a place in town', () => {
    for (const template of ["I'm from {}.", 'Are you from {}?']) {
      expect(said(template, 'Mexico', 'name')).toBe('Mexico');
      expect(said(template, 'bank', 'count')).toBeUndefined();
    }
  });

  it('gives a country the "the" its name has', () => {
    expect(said("I'm from {}.", 'United States', 'name')).toBe('the United States');
    expect(said("I'm afraid of {}.", 'future', 'mass')).toBe('the future');
    expect(said('Have you ever been to {}?', 'Netherlands', 'name')).toBe('the Netherlands');
    expect(said('Have you ever been to {}?', 'Poland', 'name')).toBe('Poland');
  });
});

describe('how many the answer says', () => {
  const said = (template: string, number: NounNumber, noun = 'phone', kind: EnglishNoun = 'count') => nounPhrase(template, noun, kind, false, number);

  it('is one where the language takes a singular form', () => {
    expect(said('I like {}.', 'one')).toBe('the phone');
    expect(said('I like {}.', 'either')).toBe('phones');
    expect(said('I like {}.', 'many')).toBe('phones');
    expect(said('Do you have any {}?', 'one')).toBe('a phone');
    expect(said('Do you have any {}?', 'either')).toBe('any phones');
    expect(said("I'd like {} too.", 'one')).toBe('a phone');
    expect(said('No {}, please.', 'one')).toBe('phone');
    // The article is the sentence's own.
    expect(said('I have a new {}.', 'one')).toBe('phone');
    expect(said('I have a new {}.', 'one', 'water', 'mass')).toBeUndefined();
    expect(said('Do you want the new {}?', 'one')).toBe('phone');
    expect(said('Do you want the new {}?', 'one', 'Oslo', 'name')).toBeUndefined();
  });

  it("leaves a noun that isn't counted alone", () => {
    expect(said('I like {}.', 'one', 'water', 'mass')).toBe('water');
    expect(said("I don't have any {}.", 'one', 'water', 'mass')).toBe('any water');
  });

  it('is one after "There\'s no" in every language', () => {
    expect(said("There's no {}.", 'either')).toBe('phone');
    expect(said("There's no {}.", 'either', 'water', 'mass')).toBe('water');
  });

  it("reads the Polish pattern's form", () => {
    const phone: FrameFiller = { ...word('phone', 'thing', 'count'), text: 'telefon' };
    const forms = { 'accusative · singular': { text: 'telefon' }, 'genitive · singular': { text: 'telefonu' } };
    const polish = (frame: string) => frameView('pl', { frame, filler: { ...phone, forms } })?.english;
    expect(polish('like')).toBe('I like the phone.');
    expect(polish('i-have-no')).toBe("I don't have a phone.");
  });
});

describe('asking what something is', () => {
  it('says "a" for one that is counted, and leaves out what "this" doesn\'t fit', () => {
    const is = (noun: string, kind: EnglishNoun) => nounPhrase('Is this {}?', noun, kind, false, 'either');
    expect(is('phone', 'count')).toBe('a phone');
    expect(is('apple', 'count')).toBe('an apple');
    expect(is('water', 'mass')).toBe('water');
    expect(is('pants', 'plural')).toBeUndefined();
    expect(is('Osaka', 'name')).toBeUndefined();
  });
});

describe('a verb in an English sentence', () => {
  it('keeps the word that is part of it', () => {
    expect(english('okay-then', word('to check in', 'task'))).toBe("I'll check in, okay?");
    expect(english('could-you', word('to wait for', 'action'))).toBe('Could you wait?');
  });

  it('is an -ing form after a preposition', () => {
    expect(english('sick-of', word('to swim', 'activity'))).toBe("I'm sick of swimming.");
  });

  it("is left out when it says \"one's\" and has no phrase of its own", () => {
    expect(english('like', word("to be on one's phone", 'activity'))).toBeNull();
    expect(english('like', { ...word("to be on one's phone", 'activity'), english: 'being on my phone' })).toBe('I like being on my phone.');
  });
});

describe('the en:: tag', () => {
  it('is read whatever its case, and written only for a kind there is', () => {
    expect(englishNounOf(['cat::food', 'EN::Mass'])).toBe('mass');
    expect(englishNounOf(['eng::some_water'])).toBeUndefined();
    expect(englishNounTagOf('count')).toBe('en::count');
    expect(englishNounTagOf('')).toBeUndefined();
  });
});
