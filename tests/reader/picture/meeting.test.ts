import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { barSaid, bubblesOf, bubbleWords, eveningOf, freshIn, inGlass, knownFacts, lineTelling, meetingAnswer, meetingSent, moodIn, nameAbove, readMet, soFarAtBar, trayTitle, waysLabel, wentAtBar, whoAnswers, whoSaid, type Met } from '../../../src/reader/picture/meeting';
import { FACTS, factDrawing, type Fact, type Meeting } from '../../../src/reader/picture/strangers';
import type { Chat } from '../../../src/reader/situations';

const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'singing', hates: 'spicy', shared: 'hates', drink: 'beer', snacks: ['peanuts'] };
type Line = Chat['lines'][number];
const met = (did: Partial<Met>, text = 'ค่ะ'): Line => ({ speaker: 'them', turn: { line: text, english: 'Yes.', words: [], unknown: [], done: false, audio: null, met: { who: 'stranger', told: [], heard: [], mood: 'talking', ...did } } satisfies SituationTurn });
const mine = (text = 'ครับ'): Line => ({ speaker: 'you', text });
const chat = (...lines: Line[]) => ({ lines, done: false });
const dog = { about: 'pet', what: 'a dog', said: 'You have a dog.', picture: 'dog!' }, horse = { about: 'pet', what: 'a horse', picture: 'horse!' };
/** Everything found out. */
const ALL = [met({}), mine('สวัสดีครับ'), met({ told: [...FACTS] })];

describe('what’s known at the bar', () => {
  it('fills in as she tells it, whoever brings it up', () => {
    const now = eveningOf(chat(met({}), mine(), met({ told: ['from', 'loves'] })), PLOY);
    expect(knownFacts(now)).toEqual(['from', 'loves']);
    expect(bubblesOf(now, PLOY)).toEqual({ from: {}, loves: { picture: factDrawing(PLOY, 'loves') } });
    expect(bubbleWords(PLOY, 'from')).toEqual({ word: 'เชียงใหม่', english: 'Chiang Mai' });
    expect(bubbleWords({ ...PLOY, language: 'pl', home: 'Kraków' }, 'from')).toEqual({ word: 'Kraków' });
    expect(bubbleWords(PLOY, 'loves')).toBeUndefined();
  });

  it('keeps the line that told it, for what’s there to see', () => {
    const from = met({ told: ['from'] }, 'มาจากเชียงใหม่ค่ะ'), again = met({ told: ['from'] }, 'เชียงใหม่ค่ะ');
    const said = (fact: Fact, ...lines: Line[]) => lineTelling(chat(...lines), PLOY, fact)?.line;
    expect(said('from', met({}), mine(), from, mine(), met({}))).toBe('มาจากเชียงใหม่ค่ะ');
    expect(said('from', met({}), mine(), from, mine(), again)).toBe('เชียงใหม่ค่ะ');
    expect(said('work', met({}), mine(), from)).toBeUndefined();
  });

  it('has her name once it’s in a line, though nothing said so, and not in another word', () => {
    expect(eveningOf(chat(met({}, 'ชื่อพลอยค่ะ')), PLOY).known.has('name')).toBe(false);
    const turn = met({}, 'ชื่อพลอยค่ะ') as Extract<Line, { speaker: 'them' }>;
    turn.turn.words = ['ชื่อ', 'พลอย', 'ค่ะ'].map((text) => ({ text, status: 'known' })) as SituationTurn['words'];
    expect(eveningOf(chat(turn), PLOY).known.has('name')).toBe(true);
    const ben: Meeting = { ...PLOY, language: 'en', name: 'Ben', spelled: 'Ben' };
    expect(eveningOf(chat(met({}, "I'm Ben.")), ben).known.has('name')).toBe(true);
    expect(eveningOf(chat(met({}, 'I like Benny.')), ben).known.has('name')).toBe(false);
  });

  it('is who the lines are by, from the first one on, and the friend’s in a conversation from when they walked in', () => {
    const lines = [met({}), mine(), met({ told: ['name'] }), met({ who: 'friend' })];
    expect(nameAbove(chat(...lines.slice(0, 2)), 0, PLOY)).toBe('Stranger');
    expect(nameAbove(chat(...lines), 0, PLOY)).toBe('Ploy');
    expect([whoSaid(chat(...lines), 2), whoSaid(chat(...lines), 3), nameAbove(chat(...lines), 3, PLOY)]).toEqual(['stranger', 'friend', 'Mali']);
  });

  it('is what the newest line changed', () => {
    const lines = [met({ told: ['from'] }), mine(), met({ told: ['from', 'work'], heard: [dog] })];
    expect(freshIn(chat(...lines), PLOY)).toEqual({ facts: ['work'], about: ['pet'], spots: [] });
    expect(freshIn(chat(...lines, mine()), PLOY)).toEqual({ facts: [], about: [], spots: [] });
  });
});

describe('what she understood of the learner', () => {
  it('is the latest of each thing, with what it was before it was put right', () => {
    const wrong = chat(met({}), mine('ม้า'), met({ heard: [horse] }));
    expect(eveningOf(wrong, PLOY).heard).toEqual([horse]);
    const right = chat(...wrong.lines, mine('ไม่ใช่ม้า หมา'), met({ heard: [{ ...dog, fixed: true }, { about: 'home', what: 'Boston' }] }));
    expect(eveningOf(right, PLOY).heard).toEqual([{ ...dog, first: 'a horse' }, { about: 'home', what: 'Boston' }]);
    // What changes goes to the end, where the newest is, and what's only said again stays where it was.
    const later = chat(...right.lines, mine(), met({ heard: [{ about: 'pet', what: 'a cat' }] }));
    expect(eveningOf(later, PLOY).heard.map((h) => h.what)).toEqual(['Boston', 'a cat']);
    expect(eveningOf(chat(...right.lines, mine(), met({ heard: [dog] })), PLOY).heard.map((h) => h.what)).toEqual(['a dog', 'Boston']);
    // Another one of the same isn't a mix-up.
    expect(eveningOf(chat(...wrong.lines, mine(), met({ heard: [dog] })), PLOY).heard).toEqual([dog]);
  });
});

describe('how she looks', () => {
  it('is as her newest line says, and listening to the waiter', () => {
    expect(moodIn(chat(met({ mood: 'surprised' }), mine()))).toBe('surprised');
    expect(moodIn(chat(met({ mood: 'surprised' }), mine(), met({ who: 'waiter', mood: 'laughing' })))).toBe('listening');
    expect(moodIn(chat())).toBe('talking');
  });
});

describe('what the screen says', () => {
  const none = eveningOf(chat(met({})), PLOY), all = eveningOf(chat(...ALL), PLOY);
  it('is who is there, and what the learner knows of them', () => {
    expect(barSaid(none, PLOY)).toBe('The stranger at the bar. What you know: nothing yet.');
    expect(barSaid(all, PLOY)).toBe("Ploy at the bar. What you know: From: Chiang Mai. Work: a nurse. Loves: singing. Can't stand: spicy food.");
  });

  it('says whose a glass is, by name only once the learner has it', () => {
    expect((['learner', 'stranger'] as const).map((g) => inGlass(all, PLOY, g).whose)).toEqual(['your', "Ploy's"]);
    expect([inGlass(none, PLOY, 'stranger').whose, inGlass(none, { ...PLOY, back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] } }, 'stranger').whose]).toEqual(['her', 'her']);
  });

  it('is how to ask, and who answers', () => {
    expect([trayTitle('from', PLOY), waysLabel('hates', PLOY)]).toEqual(["Ask where they're from", "Ways to ask what they can't stand"]);
    expect([whoAnswers(chat(met({})), PLOY), whoAnswers(chat(...ALL), PLOY)]).toEqual(['The stranger', 'Ploy']);
  });
});

describe('what the server is sent', () => {
  it('is who she is and where things stand before the next line', () => {
    const sent = meetingSent(chat(met({}), mine(), met({ told: ['from'], heard: [horse] }), mine()), PLOY);
    expect(sent).toMatchObject({ things: 5, meeting: { name: 'Ploy', spelled: 'พลอย', work: 'a nurse', known: ['from'], heard: [{ about: 'pet', what: 'a horse' }] } });
    // Nobody else comes, which is how the server knows it.
    expect(sent.meeting).not.toHaveProperty('friend');
  });

  it('is what she understood, for the feedback', () => {
    const lines = [...ALL.slice(0, 2), met({ told: [...FACTS], heard: [horse] }), mine(), met({ heard: [{ ...dog, fixed: true }] })];
    expect(meetingAnswer(chat(...lines), PLOY)).toEqual({ shows: ['pet: a horse, until the learner put it right: a dog'], off: [] });
  });
});

describe('how it went', () => {
  it('is who was met and what was found out, and nothing of what never came up', () => {
    expect(wentAtBar(chat(...ALL), PLOY, {})).toMatchObject({ title: 'You met Ploy', said: "You found out her name, where she's from, that she's a nurse, that she loves singing and that she can't stand spicy food.", heard: [], mixed: [], wrongDish: '' });
    expect(wentAtBar(chat(met({}), mine(), met({ told: ['from', 'loves'] })), PLOY, {})).toMatchObject({ title: 'You met someone new', said: "You found out where she's from and that she loves singing." });
    expect(wentAtBar(chat(met({}), mine(), met({})), PLOY, {}).said).toBe('');
    // Partway, how much there is left, and nothing of somebody there is still something to remember about.
    const soFar = (told: Fact[], m = PLOY) => soFarAtBar(eveningOf(chat(met({}), mine(), met({ told })), m), m);
    expect(soFar(['name', 'from'])).toEqual({ title: 'You met Ploy', said: 'You found out 2 of 5 things about her.' });
    expect(soFar([])).toEqual({ title: 'You met someone new', said: "You haven't found out anything about her yet." });
  });

  it('has the two words that were taken for each other', () => {
    const words = { heard: 'ม้า', heard_english: 'horse', meant: 'หมา', meant_english: 'dog' };
    const still = chat(met({}), mine(), met({ heard: [horse] })), fixed = chat(...still.lines, mine(), met({ heard: [{ ...dog, fixed: true }] }));
    expect(wentAtBar(still, PLOY, { mixed: [{ number: 1, ...words }, { number: 5, ...words }] }).mixed).toEqual([{ heard: horse, words: [{ word: 'หมา', english: 'dog' }, { word: 'ม้า', english: 'horse' }], said: 'She heard “horse”, not “dog”, and still thinks so.' }]);
    expect(wentAtBar(fixed, PLOY, { mixed: [{ number: 1, ...words }] }).mixed[0]!.said).toBe('She heard “horse” first. You corrected her.');
    expect(wentAtBar(chat(...fixed.lines, mine(), met({ told: ['name'] })), PLOY, { mixed: [{ number: 1, ...words }] }).mixed[0]!.said).toBe('Ploy heard “horse” first. You corrected her.');
  });
});

describe('a line read back', () => {
  it('is as it was, and leaves out what this app doesn’t know', () => {
    const did = { who: 'friend', told: ['name'], heard: [{ ...dog, fixed: true }], mood: 'laughing' };
    expect(readMet(JSON.parse(JSON.stringify(did)))).toEqual(did);
    expect(readMet({ who: 'bartender', told: ['name', 'age'], heard: [{ about: 'pet' }, null], mood: 'bored' })).toEqual({ who: 'stranger', told: ['name'], heard: [], mood: 'talking' });
    expect(readMet(undefined)).toEqual({ who: 'stranger', told: [], heard: [], mood: 'talking' });
  });
});

describe('someone they’ve met before', () => {
  /** A teacher now. */
  const AGAIN: Meeting = { ...PLOY, work: 'teacher', back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [dog] } };
  const knew = (fact: (typeof FACTS)[number], right = true, what = 'x') => ({ fact, what, right });
  const start = [met({ recalled: [] }), mine()];
  const ready = [...start, met({ recalled: [knew('name'), knew('from'), knew('work')], told: ['work'] }), mine(), met({ recalled: [knew('loves')], told: ['hates'] })];

  it('starts with nothing filled in but what she remembers of the learner', () => {
    const now = eveningOf(chat(...start), AGAIN);
    expect([knownFacts(now), now.heard, bubblesOf(now, AGAIN)]).toEqual([[], [dog], {}]);
    expect(nameAbove(chat(...start), 0, AGAIN)).toBe("Someone you've met");
    expect(trayTitle('work', AGAIN)).toBe('What she does');
    expect(waysLabel('work', AGAIN)).toBe('Ways to ask what she does');
  });

  it('fills in with what the learner remembers, but what’s different only once it’s found out', () => {
    const now = eveningOf(chat(...start, met({ recalled: [knew('name'), knew('work'), knew('loves', false, 'dogs')] })), AGAIN);
    expect([...now.known]).toEqual(['name']);
    expect(now.recalled).toEqual({ name: { right: true }, work: { right: true }, loves: { right: false, first: 'dogs' } });
    const found = eveningOf(chat(...ready), AGAIN);
    expect(bubblesOf(found, AGAIN).work).toEqual({ picture: factDrawing(AGAIN, 'work'), isNew: true });
    expect(bubblesOf(found, AGAIN).loves).not.toHaveProperty('isNew');
    expect(barSaid(found, AGAIN)).toContain('Work: a teacher, new.');
  });

  it('tells the server how things were and what’s been remembered', () => {
    expect(meetingSent(chat(...ready), AGAIN).meeting).toMatchObject({ work: 'a teacher', back: { was: [{ fact: 'work', what: 'a nurse' }], remembered: ['name', 'from', 'work', 'loves'] } });
    expect(meetingSent(chat(...ALL), PLOY).meeting).not.toHaveProperty('back');
  });

  it('is read from what the server said, and not where it said nothing of it', () => {
    expect(readMet({ who: 'stranger', recalled: [{ fact: 'work', what: 'a nurse', right: true }, { fact: 'age', what: '30' }, null] })!.recalled).toEqual([knew('work', true, 'a nurse')]);
    expect(readMet({ who: 'stranger' })).not.toHaveProperty('recalled');
  });
});
