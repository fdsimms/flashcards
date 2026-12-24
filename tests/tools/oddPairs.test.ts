import { describe, expect, it } from 'vitest';
import { fillersFor, framesIn, frameSaying, type FrameCategory, type FrameFiller } from '../../src/tools/frames';
import { oddNoun, oddQuality, oddVerb, waitsForWords } from '../../src/tools/oddPairs';

const noun = (template: string, ...meanings: string[]) => meanings.filter((m) => oddNoun(template, m, true));
const verb = (template: string, ...meanings: string[]) => meanings.filter((m) => oddVerb(template, m, false, false));

describe('nouns that make nonsense of a sentence', () => {
  it('are what nobody sells, in a sentence for buying', () => {
    expect(noun('How much is the {}?', 'phone', 'sun', 'wall', 'weather', 'bread', 'leg', 'kilo', 'fever', 'dream', 'bike', 'streetcar')).toEqual(['sun', 'wall', 'weather', 'leg', 'kilo', 'fever', 'dream', 'streetcar']);
    expect(noun('Two {}, please.', 'coffee', 'tooth', 'dream', 'ticket')).toEqual(['tooth', 'dream']);
    expect(noun("I'd like {} too.", 'time', 'fever', 'cold', 'tea')).toEqual(['time', 'fever', 'cold']);
  });

  it('are found by the last word, the first without its notes, and in the plural', () => {
    expect(noun('How much is the {}?', 'living room', 'the sun', 'teeth', 'mountains', 'floor (of a building)', 'swimming cap')).toEqual(['living room', 'the sun', 'teeth', 'floor (of a building)']);
    expect(noun('I work at a {}.', 'room', 'river', 'mountains', 'bank', 'swimming pool')).toEqual(['room', 'river', 'mountains']);
  });

  it('depend on the sentence: the sun can be liked, and a problem had', () => {
    expect(noun('I like {}.', 'sun', 'music', 'fever', 'face', 'mistake')).toEqual(['fever', 'face', 'mistake']);
    expect(noun('I hate {}.', 'mistake', 'rain', 'kilo', 'face')).toEqual(['kilo', 'face']);
    expect(noun("I don't have any {}.", 'time', 'problem', 'fever', 'sun', 'happiness')).toEqual(['sun', 'happiness']);
    expect(noun("I'm looking for the {}.", 'key', 'idea', 'pharmacy')).toEqual(['idea']);
    expect(noun("I'm going to the {}.", 'sky', 'sea', 'room')).toEqual(['sky']);
    expect(noun('Have you ever been to {}?', 'Krakow', 'kitchen', 'exit', 'park')).toEqual(['kitchen', 'exit']);
    expect(noun('The {} is under the table.', 'bag', 'train', 'idea')).toEqual(['train', 'idea']);
    expect(noun("It's in the {}.", 'bag', 'refrigerator', 'fork', 'chair', 'fan')).toEqual(['fork', 'chair', 'fan']);
    expect(oddNoun("It's in the {}.", 'market', false)).toBe(false);
    expect(noun("It's behind the {}.", 'station', 'entrance', 'province', 'sky')).toEqual(['province', 'sky']);
  });

  it('are all but a few in a wish, an allergy or a fear, which food and people aren\'t held to', () => {
    expect(noun('I wish you {}.', 'health', 'good luck', 'hat', 'prescription', 'age')).toEqual(['hat', 'prescription', 'age']);
    expect(noun("I'm allergic to {}.", 'cat', 'shirt', 'TV')).toEqual(['shirt', 'TV']);
    expect(noun("I'm afraid of {}.", 'dog', 'temperature', 'project')).toEqual(['temperature', 'project']);
    expect(oddNoun("I'm allergic to {}.", 'milk', false)).toBe(false);
    expect(oddNoun("I'm afraid of {}.", 'boss', false)).toBe(false);
    expect(waitsForWords('I wish you {}.')).toContain('wish');
    expect(waitsForWords('I got {}.')).toContain('done to you');
    expect(waitsForWords("I'll {} it for you.")).toContain('do to a thing');
    expect(waitsForWords('{}, please.')).toContain('how you want');
    expect(waitsForWords('I like {}.')).toBeUndefined();
  });

  it('are times too short to be the last one, in a sentence for when something started', () => {
    expect(noun('Since {}.', 'week', 'minute', 'month', 'hour', 'day', 'year')).toEqual(['minute', 'hour', 'day']);
  });

  it('leave a sentence no rule names alone', () => {
    expect(noun('What do you call the {} in Polish?', 'sun', 'fever', 'kilo')).toEqual([]);
  });
});

describe('describing words that make nonsense of a sentence', () => {
  it('are ones nobody asks for more of', () => {
    const asked = (template: string, ...meanings: string[]) => meanings.filter((m) => oddQuality(template, m));
    expect(asked('{}, please.', 'slow', 'dangerous', 'cheap', 'wrong', 'spicy')).toEqual(['dangerous', 'wrong']);
    expect(asked("It's too {}.", 'dangerous', 'wrong')).toEqual([]);
  });
});

describe('verbs that make nonsense of a sentence', () => {
  it('are welcome ones, in a sentence for something done to you', () => {
    expect(verb('I got {}.', 'to push', 'to open', 'to ask', 'to book', 'to look at')).toEqual(['to open', 'to book']);
    expect(oddVerb('I got {}.', 'to call', true, false)).toBe(false);
  });

  it('have a "what" to ask about, in a question for it', () => {
    expect(verb('What are you going to {}?', 'to eat', 'to sleep', 'to look for', 'to arrive', 'to watch')).toEqual(['to sleep', 'to arrive']);
    expect(oddVerb('What are you going to {}?', 'to choose', true, false)).toBe(false);
  });

  it('are ones that need more words after them, anywhere', () => {
    expect(verb('You have to {}.', 'to feel', 'to rest', 'to think')).toEqual(['to feel', 'to think']);
    expect(verb("He's almost {}.", 'to think', 'to fall')).toEqual(['to think']);
  });

  it('are what nobody means to do, where it is meant', () => {
    expect(verb('I want to {}.', 'to lose', 'to be late', 'to eat')).toEqual(['to lose', 'to be late']);
    expect(verb('Please {}.', 'to be late', 'to get up')).toEqual(['to be late']);
    expect(verb("Don't {}.", 'to be late', 'to forget')).toEqual([]);
    expect(verb("I've almost {}.", 'to lose', 'to forget')).toEqual([]);
  });

  it('are ones done to a person where the sentence says "it", and being something with -ing', () => {
    expect(oddVerb('If you have time, we can {}.', 'to meet', true, false)).toBe(true);
    expect(oddVerb('I need to {}.', 'to know (someone)', true, false)).toBe(true);
    expect(oddVerb('If you have time, we can {}.', 'to meet', false, false)).toBe(false);
    expect(oddVerb("He'll be {}.", 'to be late', false, true)).toBe(true);
  });

  it('are what is over in a moment, or no way to spend a day, in a sentence about all day', () => {
    const all = ['to cook', 'to write', 'to sit', 'to play', 'to finish', 'to arrive', 'to decide', 'to know', 'to get dressed'];
    expect(verb("I'll be {} all day.", ...all)).toEqual(['to finish', 'to arrive', 'to decide', 'to know', 'to get dressed']);
    expect(verb('He was {} all day.', 'to read', 'to leave')).toEqual(['to leave']);
  });

  it('are what is done once, in a sentence about every day', () => {
    expect(verb('I want to {} every day.', 'to cook', 'to swim', 'to go out', 'to get married', 'to decide', 'to stay')).toEqual(['to get married', 'to decide', 'to stay']);
  });

  it('are what nobody saves up for', () => {
    expect(verb("I'm saving up so I can {}.", 'to buy', 'to travel', 'to get up', 'to laugh')).toEqual(['to get up', 'to laugh']);
  });
});

describe('the words a sentence is asked with', () => {
  const thing = (meaning: string, categories: FrameCategory[] = ['thing']): FrameFiller => ({ id: meaning, text: meaning, meaning, categories, noun: 'count' });

  it('leave the odd ones out', () => {
    const fit = (id: string, ...words: FrameFiller[]) => fillersFor(words, frameSaying('th', id)!).map((f) => f.meaning);
    expect(fit('how-much', thing('phone'), thing('sun'), thing('mango', ['food']))).toEqual(['phone', 'mango']);
    expect(fit('afraid-of', thing('dog'), thing('table'), thing('boss', ['person']))).toEqual(['dog', 'boss']);
  });

  it('are never none, whichever sentence is asked, with a deck of everyday words', () => {
    const everyday = [
      ...['dog', 'cat', 'horse', 'phone', 'book', 'bag', 'key', 'ticket', 'health', 'luck', 'money', 'time', 'success', 'question', 'music'].map((m) => thing(m)),
      ...['bread', 'milk', 'soup', 'apple', 'coffee'].map((m) => thing(m, ['food'])), ...['bank', 'school', 'park', 'office', 'pharmacy'].map((m) => thing(m, ['place'])),
      ...['to buy', 'to travel', 'to learn', 'to go', 'to visit', 'to rest'].map((m) => thing(m, ['action', 'task', 'activity'])),
      ...['to push', 'to pull', 'to call', 'to ask', 'to check'].map((m) => ({ ...thing(m, ['action']), english: `${m.slice(3)} it` })),
      ...['doctor', 'teacher', 'friend', 'boss', 'guest'].map((m) => thing(m, ['person'])), ...['busy', 'tired', 'happy', 'bad', 'good', 'big', 'cheap', 'slow', 'quiet'].map((m) => thing(m, ['quality', 'feeling'])),
      ...['week', 'month', 'year', 'evening', 'weekend'].map((m) => thing(m, ['time'])),
    ].map((f) => ({ ...f, classifier: { text: 'อัน' } }));
    const short = framesIn('th').filter((s) => s.frame.id !== 'im-from' && !s.form && fillersFor(everyday, s).length < 5).map((s) => `${s.english} ${fillersFor(everyday, s).length}`);
    expect(short).toEqual([]);
  });
});
