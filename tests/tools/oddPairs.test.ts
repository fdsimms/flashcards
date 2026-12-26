import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { COURSES } from '../../src/tools/courses';
import { fillersFor, firstSense, FRAME_PATTERNS, framesIn, frameSaying, type FrameCategory, type FrameFiller } from '../../src/tools/frames';
import { KNOWN_NOUNS, NOUN_FACTS, nounFacts } from '../../src/tools/nounFacts';
import { LISTED_SENTENCES, nounRule, oddNoun, oddQuality, oddVerb, waitsForWords } from '../../src/tools/oddPairs';
import { KNOWN_VERBS, VERB_FACTS, verbFacts } from '../../src/tools/verbFacts';
import { wordFactsFor } from '../../sim/wordList';

const nounAs = (kind: FrameCategory) => (template: string, ...meanings: string[]) => meanings.filter((m) => oddNoun(template, m, { kinds: [kind], name: false, several: false }));
const noun = nounAs('thing');
const verb = (template: string, ...meanings: string[]) => meanings.filter((m) => oddVerb(template, m, { it: false }));
const verbIt = (template: string, ...meanings: string[]) => meanings.filter((m) => oddVerb(template, m, { it: true }));

describe('nouns that make nonsense of a sentence', () => {
  it('are what nobody sells, in a sentence for buying', () => {
    expect(noun('How much is the {}?', 'phone', 'sun', 'wall', 'weather', 'bread', 'leg', 'kilo', 'fever', 'dream', 'bike', 'streetcar')).toEqual(['sun', 'wall', 'weather', 'leg', 'kilo', 'fever', 'dream', 'streetcar']);
    expect(noun('Two {}, please.', 'coffee', 'tooth', 'dream', 'ticket')).toEqual(['tooth', 'dream']);
    expect(noun("I'd like {} too.", 'time', 'fever', 'cold', 'tea')).toEqual(['time', 'fever', 'cold']);
  });

  it('are animals, in a sentence for ordering, though a shop can have some', () => {
    for (const s of ['Two {}, please.', "I'd like {} too.", 'Can I have the {}?', 'No {}, please.']) expect(noun(s, 'dog', 'pet', 'bag'), s).toEqual(['dog', 'pet']);
    for (const s of ['Do you have any {}?', 'How much is that {}?', 'I have a {}.']) expect(noun(s, 'dog', 'pet', 'bag'), s).toEqual([]);
    expect(nounAs('food')('Two {}, please.', 'fish', 'duck')).toEqual([]);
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
    expect(noun('I need the {}.', 'key', 'problem', 'view')).toEqual(['problem', 'view']);
    expect(noun("I'm walking to the {}.", 'sky', 'sea', 'room', 'floor (of a building)')).toEqual(['sky', 'floor (of a building)']);
    expect(noun("I'm driving to the {}.", 'sea', 'room', 'wall', 'street')).toEqual(['room', 'wall', 'street']);
    expect(nounAs('food')('I like {} more than coffee.', 'tea', 'salt', 'soup')).toEqual(['salt']);
    expect(noun('Have you ever been to {}?', 'Krakow', 'kitchen', 'exit', 'park')).toEqual(['kitchen', 'exit']);
    expect(noun('This is my {}.', 'phone', 'sun', 'fever')).toEqual(['sun', 'fever']);
    expect(nounAs('person')('This is my {}.', 'sister', 'friend', 'waiter', 'man')).toEqual(['waiter', 'man']);
    expect(nounAs('person')('This is our {}.', 'sister', 'wife', 'husband', 'boyfriend')).toEqual(['wife', 'husband', 'boyfriend']);
    for (const s of ['This is my {}.', 'This is our {}.']) expect(noun(s, 'dog', 'horse', 'spider', 'mosquito', 'moose'), s).toEqual(['spider', 'mosquito', 'moose']);
    for (const s of ['Do you want the new {}?', "I'm looking for the new {}."]) expect(noun(s, 'phone', 'jacket', 'river', 'cow', 'present', 'idea'), s).toEqual(['river', 'cow', 'present', 'idea']);
    expect(noun('The {} is under the table.', 'bag', 'train', 'idea')).toEqual(['train', 'idea']);
    expect(noun("It's in the {}.", 'bag', 'refrigerator', 'fork', 'chair', 'fan')).toEqual(['fork', 'chair', 'fan']);
    expect(nounAs('place')("It's in the {}.", 'market')).toEqual([]);
    expect(noun("It's behind the {}.", 'station', 'entrance', 'province', 'sky')).toEqual(['province', 'sky']);
  });

  it('are all but a few in a wish, an allergy or a fear, which food and people aren\'t held to', () => {
    expect(noun('I wish you {}.', 'health', 'good luck', 'hat', 'prescription', 'age')).toEqual(['hat', 'prescription', 'age']);
    expect(noun("I'm allergic to {}.", 'cat', 'shirt', 'TV')).toEqual(['shirt', 'TV']);
    expect(noun("I'm afraid of {}.", 'dog', 'temperature', 'project')).toEqual(['temperature', 'project']);
    expect(nounAs('food')("I'm allergic to {}.", 'milk')).toEqual([]);
    expect(waitsForWords('I wish you {}.', false)).toContain('wish');
    expect(waitsForWords('I got {}.', true)).toContain('done to you');
    expect(waitsForWords("I'll {} it for you.", true)).toContain('do to a thing');
    expect(waitsForWords('{}, please.', false)).toContain('how you want');
    expect(waitsForWords('Have fun {}!', true)).toContain('something fun');
    expect(waitsForWords('I might {}.', true)).toBeUndefined();
    expect(waitsForWords('I like {}.', false)).toBeUndefined();
  });

  it('are times too short to be the last one, in a sentence for when something started', () => {
    expect(noun('Since {}.', 'week', 'minute', 'month', 'hour', 'day', 'year')).toEqual(['minute', 'hour', 'day']);
  });

  it('are never more than one of what there is one of, in any sentence', () => {
    const several = (template: string, ...meanings: string[]) => meanings.filter((m) => oddNoun(template, m, { kinds: ['thing'], name: false, several: true }));
    expect(several('I like {} a lot.', 'sun', 'cloud', 'life', 'subway', 'dog')).toEqual(['sun', 'life', 'subway']);
    expect(several('A sentence no rule names: {}.', 'world', 'dog')).toEqual(['world']);
    expect(noun('Where is the {}?', 'sun')).toEqual([]);
  });

  it('are what there is one of, where the English says several and the language does not', () => {
    // Thai and Japanese nouns have no plural, so the sentence's own English is what says it.
    const thing = (id: string, meaning: string): FrameFiller => ({ id, text: id, meaning, categories: ['thing'], noun: 'count' });
    for (const language of ['th', 'ja'] as const) expect(fillersFor([thing('1', 'sun'), thing('2', 'flower')], frameSaying(language, 'like')!).map((f) => f.id), language).toEqual(['2']);
  });

  it('are what is all around, in a question about what something is', () => {
    expect(noun('Is this {}?', 'sun', 'sky', 'world', 'weather', 'leg', 'flower')).toEqual(['sun', 'sky', 'world', 'weather', 'leg']);
    expect(noun('Where is the {}?', 'sky', 'bank')).toEqual(['sky']);
    expect(noun("I'll take this {}.", 'reservation', 'jacket')).toEqual(['reservation']);
    expect(noun('{} is my favorite.', 'bank', 'office', 'park', 'café')).toEqual(['bank', 'office']);
    expect(noun('This is {}.', 'moon', 'nature', 'flower')).toEqual(['moon', 'nature']);
  });

  it('are never money itself, where something is bought', () => {
    expect(noun('How much is the {}?', 'cash', 'lamp', 'email')).toEqual(['cash', 'email']);
    expect(noun("I'll take this {}.", 'cash', 'lamp')).toEqual(['cash']);
    expect(noun("We don't have any {}.", 'cash', 'help')).toEqual(['help']);
  });

  it('leave a sentence no rule names alone', () => {
    expect(noun('What do you call the {} in Polish?', 'sun', 'fever', 'kilo')).toEqual([]);
  });
});

describe('nouns in a sentence about liking or a habit', () => {
  it('are ones that make someone happy, or that people get hooked on, used to or sick of', () => {
    expect(noun('{} makes me happy.', 'song', 'spoon', 'gift', 'wall', 'homework')).toEqual(['spoon', 'wall', 'homework']);
    expect(noun("I'm hooked on {}.", 'phone', 'ball', 'game', 'letter (mail)')).toEqual(['ball', 'letter (mail)']);
    expect(noun("I'm used to the {}.", 'weather', 'ball', 'bed', 'ticket (travel, entry)')).toEqual(['ball', 'ticket (travel, entry)']);
    expect(noun("I'm sick of {}.", 'homework', 'key (for a lock)', 'rain')).toEqual(['key (for a lock)']);
  });

  it('can be hated without being liked', () => {
    expect(noun('I like {}.', 'homework', 'mosquito', 'hats', 'spoon')).toEqual(['homework', 'mosquito', 'spoon']);
    expect(noun("I don't like {}.", 'homework', 'mosquito', 'hats', 'spoon')).toEqual(['spoon']);
    // Two facts to pass: "cough" is something bad, and still nobody says "I don't like cough."
    expect(noun("I don't like {}.", 'cough', 'flu', 'coffee')).toEqual(['cough', 'flu']);
    expect(noun('I hate {}.', 'cough')).toEqual([]);
  });

  it('are any food or activity the table does not have, but not any thing', () => {
    expect(nounAs('food')("I'm hooked on {}.", 'boat noodles', 'salt', 'pad Thai')).toEqual(['salt']);
    expect(nounAs('activity')('{} makes me happy.', 'yoga', 'meeting')).toEqual(['meeting']);
    expect(noun('{} makes me happy.', 'flibber')).toEqual(['flibber']);
    expect(nounAs('food')("I'm used to the {}.", 'mango', 'coffee')).toEqual(['mango']);
  });

  it('are any city or country, which anyone gets used to', () => {
    expect(oddNoun("I'm used to the {}.", 'Krakow', { kinds: ['place'], name: true, several: false })).toBe(false);
    expect(nounAs('place')("I'm used to the {}.", 'waterfall', 'city')).toEqual(['waterfall']);
  });

  it('go in the practical sentences as before, whether the table has them or not', () => {
    expect(noun('Where is the {}?', 'spoon', 'flibber')).toEqual([]);
    expect(noun("Don't forget the {}.", 'spoon', 'flibber')).toEqual([]);
  });
});

describe('nouns in a sentence about the body, or going somewhere every day', () => {
  it('are parts there are two or more of, where they hurt together', () => {
    expect(noun('My {} hurts.', 'head', 'hand', 'back', 'beard')).toEqual(['beard']);
    expect(noun('My {} hurt.', 'head', 'hand', 'back', 'tooth', 'stomach')).toEqual(['head', 'back', 'stomach']);
  });

  it('are not rooms or a door, every day', () => {
    const place = nounAs('place');
    expect(place('I walk to the {} every day.', 'park', 'kitchen', 'exit', 'school')).toEqual(['kitchen', 'exit']);
    expect(place("I'm walking to the {}.", 'park', 'kitchen')).toEqual([]);
    expect(place("It's in the {}.", 'kitchen', 'floor')).toEqual(['floor']);
  });

  it('can be a favorite, held to that sentence and not to "This is my"', () => {
    expect(noun('This is my favorite {}.', 'song', 'check', 'exit')).toEqual(['check', 'exit']);
  });
});

describe('nouns in the sentences for a trip, a shop and a day', () => {
  const place = nounAs('place');
  const time = nounAs('time');

  it('are as far as a taxi or a bus goes, so a town by name and not a country', () => {
    for (const s of ['Take me to the {}, please.', 'Does this bus go to the {}?']) expect(place(s, 'Bangkok', 'Thailand', 'airport', 'kitchen', 'hometown')).toEqual(['Thailand', 'kitchen', 'hometown']);
    expect(place('Can you recommend a {}?', 'hotel', 'beach', 'airport', 'hometown')).toEqual(['airport', 'hometown']);
  });

  it('are what runs out, what is lent and what is eaten', () => {
    expect(noun("We're out of {}.", 'paper', 'ticket', 'phone', 'table')).toEqual(['phone', 'table']);
    expect(noun('Is this your {}?', 'dog', 'bee', 'snake')).toEqual(['bee', 'snake']);
    expect(noun('Can I borrow the {}?', 'pen', 'umbrella', 'toothbrush', 'sun')).toEqual(['toothbrush', 'sun']);
    expect(nounAs('food')("I can't eat {}.", 'shrimp', 'coffee', 'breakfast')).toEqual(['coffee', 'breakfast']);
  });

  it('are days to see someone on, and never one still to come or a part of the day to count from', () => {
    expect(time('See you {}.', 'Monday', 'tomorrow', 'tonight', 'month', 'morning', 'yesterday')).toEqual(['month', 'morning', 'yesterday']);
    expect(time('Last {}.', 'week', 'Monday', 'summer', 'morning', 'night', 'minute')).toEqual(['morning', 'night', 'minute']);
    expect(time('Since {}.', 'Monday', 'yesterday', 'summer', 'hot season', 'tomorrow', 'today', 'afternoon')).toEqual(['hot season', 'tomorrow', 'today', 'afternoon']);
    // The learner's own Thai ตอน_.
    expect(time('In the {}.', 'morning', 'nighttime (not one night)', 'hot season', 'noon', 'month', 'minute')).toEqual(['noon', 'month', 'minute']);
  });

  it('are parts of the body only where the sentence is about one', () => {
    expect(noun('This is the {}.', 'book', 'head')).toEqual(['head']);
  });

  it('are people in the learner\'s home, to live with', () => {
    expect(nounAs('person')('I live with {}.', 'mother', 'friend', 'boss', 'waiter')).toEqual(['boss', 'waiter']);
  });
});

describe('people in a sentence about the learner\'s life', () => {
  const person = nounAs('person');

  it('are ones to miss, be proud of or be afraid of', () => {
    for (const s of ['I miss {}.', "I'm proud of {}.", "I'm worried about {}.", "I'm jealous of {}."]) expect(person(s, 'mother', 'repairman', 'teacher', 'friend', 'customer')).toEqual(['repairman', 'customer']);
    expect(person("I'm afraid of {}.", 'boss', 'younger sister', 'older sister', 'dentist', 'tour guide')).toEqual(['younger sister', 'tour guide']);
    expect(person('I have a {}.', 'older brother', 'customer', 'tourist')).toEqual(['tourist']);
  });

  it('are ones whose book it is, or who are thanked by the word for them', () => {
    expect(person("It's my {}'s book.", 'friend', 'older brother', 'baby', 'foreigner')).toEqual(['baby', 'foreigner']);
    expect(person('Thank you, {}!', 'mother', 'doctor', 'sir', 'friend', 'boss', 'thief', 'person', 'wife')).toEqual(['boss', 'thief', 'person', 'wife']);
  });

  it('are anyone, to trust, visit or be angry at', () => {
    for (const s of ['I trust {}.', "I'm going with {}.", "I'm waiting for {}."]) expect(person(s, 'mother', 'police', 'thief'), s).toEqual(['thief']);
    for (const s of ['I trust {}.', "I'm angry at {}.", "I'm going to see {}."]) expect(person(s, 'repairman', 'mother', 'flibber')).toEqual([]);
  });
});

describe('what the app knows of nouns', () => {
  /** The sentences that suit any noun of their kind. A new sentence goes here, or in NOUN_RULES (oddPairs.ts) with what it needs. */
  const ANY = ["I'm angry at {}.", 'I feel sorry for {}.', "I'm annoyed by {}.", "We're talking about {}.", "I'm helping {}.", "I'm a {}.", "I'm from {}.", 'Are you from {}?', 'What is {} doing?', 'What does "{}" mean?', 'What do you call the {} in Thai?', 'What do you call the {} in Polish?', "I'm calling {}.", "It's {}'s book."];
  const NOUN_SLOTS: readonly FrameCategory[] = ['thing', 'food', 'place', 'activity', 'person', 'time'];

  it('is asked for by every sentence with a noun in its gap, or the sentence suits any', () => {
    const said = Object.keys(FRAME_PATTERNS).flatMap((l) => framesIn(l as Language)).filter((s) => !s.verb && !s.pattern.names && s.slot.some((c) => NOUN_SLOTS.includes(c))).map((s) => s.english);
    expect([...new Set(said)].filter((s) => !nounRule(s)).sort()).toEqual([...ANY].sort());
  });

  it('is only ever a fact there is', () => {
    expect(KNOWN_NOUNS.flatMap((n) => [...nounFacts(n)!]).filter((f) => !(f in NOUN_FACTS))).toEqual([]);
    expect(KNOWN_NOUNS).toEqual([...KNOWN_NOUNS].sort());
  });

  it('covers every thing and person of the courses', () => {
    const missing = Object.entries(COURSES).flatMap(([language, units]) => units!.flatMap((u) => u.words.flatMap(([entry, meaning]) => {
      const known = wordFactsFor(language as Language)?.get(entry);
      return known?.kind === 'noun' && (known.category === 'thing' || known.category === 'person') && !nounFacts(firstSense(meaning)) ? [firstSense(meaning)] : [];
    })));
    // One left out of nounFacts.ts is never asked about liking or closeness. Add its line, with no facts when none fit.
    expect([...new Set(missing)]).toEqual([]);
  });
});

describe('describing words that make nonsense of a sentence', () => {
  it('are ones nobody asks for more of', () => {
    const asked = (template: string, ...meanings: string[]) => meanings.filter((m) => oddQuality(template, m, false));
    expect(asked('{}, please.', 'slow', 'dangerous', 'cheap', 'wrong', 'spicy')).toEqual(['dangerous', 'wrong']);
    expect(asked("It's too {}.", 'dangerous', 'wrong', 'public', 'older')).toEqual(['wrong', 'public', 'older']);
  });

  it('are ones with no more or less of them, or that need a noun after them', () => {
    expect(['cheap', 'single', 'dark blue', 'free'].filter((m) => oddQuality("It's {}.", m, true))).toEqual(['single', 'dark blue', 'free']);
    expect(['free', 'many', 'dark blue'].filter((m) => oddQuality("It's not {}.", m, false))).toEqual(['many']);
  });
});

describe('describing words in the sentences for a shop', () => {
  const asked = (template: string, ...meanings: string[]) => meanings.filter((m) => oddQuality(template, m, false));

  it('are ones a thing for sale has more of', () => {
    expect(['cheap', 'big', 'shy', 'late', 'red', 'wrong'].filter((m) => oddQuality("Do you have one that's {}?", m, true))).toEqual(['shy', 'late', 'red', 'wrong']);
  });

  it('are about a thing, and a color is not "at all"', () => {
    expect(asked("It's probably {}.", 'expensive', 'red', 'shy')).toEqual(['shy']);
    expect(asked("It's not {} at all.", 'expensive', 'red', 'wrong', 'shy')).toEqual(['red', 'wrong', 'shy']);
    expect(['expensive', 'shy', 'terrible'].filter((m) => oddQuality('This one is {}.', m, true))).toEqual(['shy', 'terrible']);
  });
});

describe('verbs that make nonsense of a sentence', () => {
  it('are what nobody is thanked for, asked to do or plans', () => {
    expect(verb('Thank you for {}.', 'to wait', 'to sleep', 'to explain', 'to fall', 'to quit')).toEqual(['to sleep', 'to fall', 'to quit']);
    expect(verb('Could you {}?', 'to wait', 'to sleep', 'to arrive')).toEqual(['to sleep', 'to arrive']);
    expect(verb("I'm planning to {}.", 'to travel', 'to forget', 'to hurry', 'to get up')).toEqual(['to forget', 'to hurry']);
    expect(verb("I'd like to {}.", 'to eat', 'to hurry', 'to lose', 'to breathe')).toEqual(['to hurry', 'to lose', 'to breathe']);
    expect(verb("Don't {}.", 'to be late', 'to forget', 'to joke', 'to arrive')).toEqual(['to arrive']);
  });

  it('are welcome ones, in a sentence for something done to you', () => {
    expect(verb('I got {}.', 'to push', 'to open', 'to ask', 'to book', 'to look at')).toEqual(['to open', 'to book']);
    expect(oddVerb('I got {}.', 'to call', { it: true })).toBe(false);
  });

  it('have a "what" to ask about, in a question for it', () => {
    expect(verb('What are you going to {}?', 'to eat', 'to sleep', 'to look for', 'to arrive', 'to watch', 'to invite', 'to flibber')).toEqual(['to sleep', 'to arrive', 'to invite', 'to flibber']);
    expect(oddVerb('What are you going to {}?', 'to choose', { it: true })).toBe(false);
  });

  it('are ones whose English needs more after them, said without it', () => {
    expect(verb('I might {}.', 'to feel', 'to rest', 'to keep', 'to figure out')).toEqual(['to feel', 'to keep', 'to figure out']);
    expect(verbIt('I might {}.', 'to feel', 'to keep', 'to figure out')).toEqual(['to feel']);
    expect(verb('I have {}.', 'to manage (more common word)', 'to eat')).toEqual(['to manage (more common word)']);
    expect(verbIt('I have {}.', 'to manage (more common word)')).toEqual([]);
    // Nobody is "it".
    expect(verbIt('If you have time, we can {}.', 'to meet', 'to know (someone)', 'to cook')).toEqual(['to meet', 'to know (someone)']);
    expect(verb('If you have time, we can {}.', 'to meet')).toEqual([]);
  });

  it('are over in a moment, or never done, where the sentence says otherwise', () => {
    expect(verb("I'm {} right now.", 'to cook', 'to arrive', 'to find out', 'to wait')).toEqual(['to arrive', 'to find out']);
    expect(verb("I'll be {} all day.", 'to cook', 'to finish', 'to work', 'to get dressed')).toEqual(['to finish', 'to get dressed']);
    expect(verb('Have you {} yet?', 'to eat', 'to pay', 'to sleep', 'to wait')).toEqual(['to sleep', 'to wait']);
    expect(verb('I want to {} every day.', 'to swim', 'to exercise', 'to get married', 'to decide')).toEqual(['to get married', 'to decide']);
    expect(verb("I'm saving up so I can {}.", 'to travel', 'to get up', 'to laugh')).toEqual(['to get up', 'to laugh']);
  });

  it('can make sense once they are said with "it"', () => {
    expect(verb('Do you {}, sir?', 'to read', 'to work', 'to eat', 'to pay', 'to sleep')).toEqual(['to eat', 'to pay', 'to sleep']);
    expect(verb('You can {} here.', 'to park', 'to rest', 'to speak', 'to arrive')).toEqual(['to speak', 'to arrive']);
    expect(verb("Since I have to {}, I'm staying home.", 'to work', 'to rest', 'to speak', 'to push')).toEqual(['to speak', 'to push']);
    expect(verb("I'm coming even though I have to {}.", 'to work', 'to rest')).toEqual(['to rest']);
    expect(verb('Have you ever {}?', 'to fly', 'to eat', 'to open')).toEqual(['to eat', 'to open']);
    expect(verbIt('Have you ever {}?', 'to eat', 'to open', 'to remember')).toEqual(['to remember']);
  });

  it('are not "be" and a word, said as it is listed: "I be careful too."', () => {
    for (const s of ['I {} too.', 'I {} every day.', "If you {}, you'll understand.", 'I hope you {}.']) expect(verb(s, 'to be careful', 'to be late', 'to study'), s).toEqual(expect.arrayContaining(['to be careful', 'to be late']));
    expect(verb('I need to {}.', 'to be careful')).toEqual([]);
  });

  it('are what people do that often, or then, in a sentence that lists them', () => {
    expect(verb('Do you {} often?', 'to swim', 'to cook', 'to sleep', 'to graduate')).toEqual(['to sleep', 'to graduate']);
    expect(verb('I {} early.', 'to get up', 'to get ready', 'to come', 'to cook')).toEqual(['to cook']);
    expect(verb('I {} every day.', 'to work', 'to exercise', 'to wake up', 'to get married')).toEqual(['to wake up', 'to get married']);
    expect(verb('I {} before bed.', 'to read', 'to take a shower', 'to drive', 'to work')).toEqual(['to drive', 'to work']);
    expect(verb('Could you {} again?', 'to explain', 'to wait', 'to hurry')).toEqual(['to wait', 'to hurry']);
    expect(verb("I'm tired because I {}.", 'to work', 'to swim', 'to sit')).toEqual(['to sit']);
  });

  it('are what people do that often in a question about it, and in the evening before bed', () => {
    expect(verb('Do you usually {}?', 'to eat', 'to walk', 'to shave', 'to fall', 'to wait', 'to get married')).toEqual(['to fall', 'to wait', 'to get married']);
    for (const s of ['I {} before bed.', 'I usually {} before bed.']) expect(verb(s, 'to read', 'to take a shower', 'to get up', 'to drive'), s).toEqual(['to get up', 'to drive']);
    expect(verb('If I were you, I would {}.', 'to wait', 'to quit', 'to forget', 'to fall')).toEqual(['to forget', 'to fall']);
  });

  it('are what two people do with time to spare, what someone is told to do, and what someone is made to', () => {
    expect(verbIt("I've {} by mistake.", 'to send', 'to find', 'to look for', 'to fix')).toEqual(['to find', 'to look for', 'to fix']);
    for (const s of ['If you have time, we can {}.', 'If you have time, do you want to {}?']) expect(verb(s, 'to eat', 'to dance', 'to hurry', 'to get married'), s).toEqual(['to hurry', 'to get married']);
    expect(verb('You should {}.', 'to rest', 'to smoke', 'to fall')).toEqual(['to smoke', 'to fall']);
    expect(verb("I'll make him {}.", 'to wait', 'to laugh', 'to fall', 'to win')).toEqual(['to fall', 'to win']);
  });

  it('are done before leaving, by accident or on purpose, as the sentence has it', () => {
    expect(verb("I'll {} first, then go.", 'to eat', 'to pay', 'to go home', 'to leave')).toEqual(['to go home', 'to leave']);
    expect(verb("I didn't mean to {}.", 'to fall asleep', 'to push', 'to study', 'to die')).toEqual(['to study', 'to die']);
    expect(verb('He refuses to {}.', 'to eat', 'to understand', 'to fall', 'to refuse')).toEqual(['to fall', 'to refuse']);
  });

  it('go by the note\'s own phrase, which is what the sentence says, before its meaning', () => {
    expect(oddVerb("I'm {} right now.", 'to look for', { it: true, phrase: 'find it' })).toBe(true);
    expect(oddVerb("I'm {} right now.", 'to look for', { it: true })).toBe(false);
    expect(oddVerb('Where do you {}?', 'to park', { it: false, phrase: 'park here' })).toBe(true);
  });

  it('are any the table does not have, in a sentence that needs something of its verb or without an object', () => {
    const unknown = 'to flibber';
    expect(oddVerb('Thank you for {}.', unknown, { it: true })).toBe(true);
    expect(oddVerb('I might {}.', unknown, { it: true })).toBe(false);
    expect(oddVerb('I might {}.', unknown, { it: false })).toBe(true);
    expect(oddVerb('I might {}.', unknown, { it: false, phrase: 'flibber here' })).toBe(false);
  });

  it('are the same in a sentence the learner wrote that opens like one of the app\'s', () => {
    expect(verb('I want to {} tonight.', 'to eat', 'to lose')).toEqual(['to lose']);
    expect(verb('My sister {} on Mondays.', 'to eat', 'to lose')).toEqual([]);
  });
});

describe('what the app knows of verbs', () => {
  const said = Object.keys(FRAME_PATTERNS).flatMap((l) => framesIn(l as Language)).filter((s) => s.verb).map((s) => s.english);

  it('is asked for by every sentence with a verb in its gap, in every language', () => {
    // A new one goes in VERB_SENTENCES (oddPairs.ts) with what it needs of the verb, or "Thank you for sleeping." comes back.
    expect([...new Set(said)].filter((s) => !LISTED_SENTENCES.has(s))).toEqual([]);
    expect([...LISTED_SENTENCES.keys()].filter((s) => !said.includes(s))).toEqual([]);
  });

  it('is only ever a fact there is, about a verb there is', () => {
    const facts = new Set([...Object.keys(VERB_FACTS), 'it']);
    const sentences = [...LISTED_SENTENCES.values()];
    expect(sentences.flatMap((s) => s.needs.split(/[ |]/)).filter((f) => f && !facts.has(f))).toEqual([]);
    expect(KNOWN_VERBS.flatMap((v) => [...verbFacts(v)!.facts]).filter((f) => !facts.has(f))).toEqual([]);
    expect(sentences.flatMap((s) => [s.also, s.not, s.only]).flatMap((list) => list?.split(', ') ?? []).filter((v) => !KNOWN_VERBS.includes(v))).toEqual([]);
    expect(KNOWN_VERBS).toEqual([...KNOWN_VERBS].sort());
  });

  it('covers every verb of the courses', () => {
    const meanings = Object.values(COURSES).flatMap((units) => units!.flatMap((u) => u.words.map(([, meaning]) => meaning)));
    const verbs = meanings.map(firstSense).filter((m) => /^to (?!the )/.test(m));
    expect(verbs.length).toBeGreaterThan(100);
    expect([...new Set(verbs)].filter((v) => !verbFacts(v))).toEqual([]);
  });
});

describe('the words a sentence is asked with', () => {
  const thing = (meaning: string, categories: FrameCategory[] = ['thing']): FrameFiller => ({ id: meaning, text: meaning, meaning, categories, noun: 'count' });

  it('are food only, where the language says "don\'t put it in" for "No {}, please."', () => {
    const fit = (language: Language) => fillersFor([thing('phone'), thing('ice', ['food'])].map((f) => ({ ...f, forms: { 'genitive · singular': { text: f.text } } })), frameSaying(language, 'without')!).map((f) => f.meaning);
    expect(fit('th')).toEqual(['ice']);
    expect(fit('ja')).toEqual(['ice']);
    expect(fit('pl')).toEqual(['phone', 'ice']);
  });

  it('leave the odd ones out', () => {
    const fit = (id: string, ...words: FrameFiller[]) => fillersFor(words, frameSaying('th', id)!).map((f) => f.meaning);
    expect(fit('how-much', thing('phone'), thing('sun'), thing('mango', ['food']))).toEqual(['phone', 'mango']);
    expect(fit('afraid-of', thing('dog'), thing('table'), thing('boss', ['person']))).toEqual(['dog', 'boss']);
  });

  it('are never none, whichever sentence is asked, with a deck of everyday words', () => {
    const everyday = [
      ...['dog', 'cat', 'horse', 'phone', 'book', 'bag', 'key', 'ticket', 'health', 'luck', 'money', 'time', 'success', 'question', 'music', 'pen', 'umbrella', 'paper', 'soap', 'medicine'].map((m) => thing(m)),
      ...['bread', 'milk', 'soup', 'apple', 'coffee', 'shrimp', 'egg'].map((m) => thing(m, ['food'])), ...['bank', 'school', 'park', 'office', 'pharmacy', 'house', 'hotel', 'beach'].map((m) => thing(m, ['place'])),
      ...['to buy', 'to travel', 'to learn', 'to go', 'to visit', 'to rest', 'to cook', 'to swim', 'to drive', 'to dance', 'to clean', 'to read', 'to write', 'to fall', 'to forget', 'to get lost', 'to cry', 'to be late', 'to take a shower'].map((m) => thing(m, ['action', 'task', 'activity'])),
      ...['to push', 'to pull', 'to call', 'to ask', 'to check', 'to open', 'to close', 'to use', 'to write', 'to wash'].map((m) => ({ ...thing(m, ['action']), english: `${m.slice(3)} it` })),
      ...['doctor', 'teacher', 'friend', 'boss', 'guest', 'mother', 'brother', 'father', 'sister'].map((m) => thing(m, ['person'])), ...['busy', 'tired', 'happy', 'bad', 'good', 'big', 'cheap', 'slow', 'quiet'].map((m) => thing(m, ['quality', 'feeling'])),
      ...['week', 'month', 'year', 'evening', 'weekend', 'summer'].map((m) => thing(m, ['time'])),
      ...['Monday', 'Tuesday', 'Friday', 'Sunday', 'today', 'tomorrow'].map((m) => ({ ...thing(m, ['time']), noun: 'name' as const })),
    ].map((f) => ({ ...f, classifier: { text: 'อัน' } }));
    // "My {} hurts." takes only the Thai words it lists, which these aren't.
    const short = framesIn('th').filter((s) => !['im-from', 'hurts'].includes(s.frame.id) && !s.form && fillersFor(everyday, s).length < 5).map((s) => `${s.english} ${fillersFor(everyday, s).length}`);
    expect(short).toEqual([]);
  });
});
