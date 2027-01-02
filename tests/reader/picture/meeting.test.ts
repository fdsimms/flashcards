import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { askLabel, barNote, barSaid, bubblesOf, bubbleWords, eveningOf, factSaid, freshIn, heardLabel, heardTitle, inGlass, introduceLabel, lineTelling, MEETING_LINES, meetingAnswer, meetingSent, moodsIn, nameAbove, readMet, shownFacts, trayTitle, walkedIn, waysLabel, wentAtBar, whoAnswers, whoSaid, type Met } from '../../../src/reader/picture/meeting';
import { FACTS, factDrawing, type Fact, type Meeting } from '../../../src/reader/picture/strangers';
import type { Chat } from '../../../src/reader/situations';

const PLOY: Meeting = { game: 'meet', language: 'th', name: 'Ploy', spelled: 'พลอย', gender: 'female', face: 'denim', manner: 'shy', home: 'Chiang Mai', work: 'nurse', loves: 'singing', hates: 'spicy', shared: 'hates', drink: 'beer', snacks: ['peanuts'] };
type Line = Chat['lines'][number];
const met = (did: Partial<Met>, text = 'ค่ะ'): Line => ({ speaker: 'them', turn: { line: text, english: 'Yes.', words: [], unknown: [], done: false, audio: null, met: { who: 'stranger', told: [], heard: [], introduced: [], mood: 'talking', ...did } } satisfies SituationTurn });
const mine = (text = 'ครับ'): Line => ({ speaker: 'you', text });
const chat = (...lines: Line[]) => ({ lines, done: false });
const dog = { about: 'pet', what: 'a dog', picture: 'dog!' }, horse = { about: 'pet', what: 'a horse', picture: 'horse!' };
/** Everything found out, and the friend come over. */
const ALL = [met({}), mine('สวัสดีครับ'), met({ told: [...FACTS] })], FRIEND = [...ALL, met({ who: 'friend' }, 'สวัสดีจ้ะ')];

describe('what’s known at the bar', () => {
  it('fills in as she tells it, whoever brings it up', () => {
    const now = eveningOf(chat(met({}), mine(), met({ told: ['from', 'loves'] })), PLOY);
    expect(shownFacts(now)).toEqual(['from', 'loves']);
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
    // Over the friend it's theirs to remember, until they've said it right.
    const met_ = [from, mine(), met({ who: 'friend' }, 'สวัสดีจ้ะ')];
    expect(said('from', ...met_)).toBeUndefined();
    expect(said('from', ...met_, mine(), met({ who: 'friend', introduced: [{ fact: 'from', what: 'Chiang Mai', right: true }] }))).toBe('มาจากเชียงใหม่ค่ะ');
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

  it('is who the lines are by, from the first one on', () => {
    const lines = [met({}), mine(), met({ told: ['name'] }), met({ who: 'friend' })];
    expect(nameAbove(chat(...lines.slice(0, 2)), 0, PLOY)).toBe('Someone new');
    expect(nameAbove(chat(...lines), 0, PLOY)).toBe('Ploy');
    expect([whoSaid(chat(...lines), 2), whoSaid(chat(...lines), 3), nameAbove(chat(...lines), 3, PLOY)]).toEqual(['stranger', 'friend', 'Mali']);
  });

  it('is what the newest line changed', () => {
    const lines = [met({ told: ['from'] }), mine(), met({ told: ['from', 'work'], heard: [dog] })];
    expect(freshIn(chat(...lines), PLOY)).toEqual({ facts: ['work'], about: ['pet'], spots: [] });
    expect(freshIn(chat(...lines, mine()), PLOY)).toEqual({ facts: [], about: [], spots: [] });
    // The bubbles start empty again over the friend, which isn't something new.
    expect(freshIn(chat(...FRIEND), PLOY).facts).toEqual([]);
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

describe('the friend', () => {
  it('walks in once all is known, or after long enough, and waits for the learner', () => {
    expect(walkedIn(chat(...ALL.slice(0, 1)), PLOY)).toBe(false);
    expect(walkedIn(chat(...ALL), PLOY)).toBe(true);
    expect(walkedIn(chat(...ALL, mine()), PLOY)).toBe(false);
    expect(walkedIn({ ...chat(...ALL), done: true }, PLOY)).toBe(false);
    expect(walkedIn(chat(...FRIEND), PLOY)).toBe(false);
    const long = Array.from({ length: 16 }, () => [met({}), mine()]).flat();
    expect(walkedIn(chat(...long.slice(0, 30), met({})), PLOY)).toBe(false);
    expect(walkedIn(chat(...long, met({})), PLOY)).toBe(true);
    // All of it fits in what a conversation here can have.
    expect(long.length + 2 * 10).toBeLessThan(MEETING_LINES);
  });

  it('is told each thing once it’s said right, and the bubbles start empty', () => {
    expect(shownFacts(eveningOf(chat(...FRIEND), PLOY))).toEqual([]);
    const lines = [...FRIEND, mine('พลอยเป็นหมอ'), met({ introduced: [{ fact: 'work', what: 'a doctor', right: false }] }), mine('พลอยเป็นพยาบาล'), met({ who: 'friend', introduced: [{ fact: 'work', what: 'a nurse', right: true }] })];
    expect(shownFacts(eveningOf(chat(...lines.slice(0, 6)), PLOY))).toEqual([]);
    const { told } = eveningOf(chat(...lines), PLOY);
    expect(told.work).toEqual({ what: 'a nurse', right: true, first: 'a doctor', line: 6 });
    expect(freshIn(chat(...lines), PLOY).facts).toEqual(['work']);
  });

  it('hears it after the learner asked her again, which is kept', () => {
    const lines = [...FRIEND, mine('ชอบอะไรนะ'), met({ told: ['loves'] }), mine('พลอยชอบร้องเพลง'), met({ who: 'friend', introduced: [{ fact: 'loves', what: 'singing', right: true }] })];
    expect(eveningOf(chat(...lines), PLOY).told.loves).toEqual({ what: 'singing', right: true, again: true, line: 6 });
    // Correcting the learner says it too, and isn't being asked.
    const fixed = [...FRIEND, mine(), met({ told: ['loves'], introduced: [{ fact: 'loves', what: 'dancing', right: false }] })];
    expect(eveningOf(chat(...fixed), PLOY).told.loves).toEqual({ what: 'dancing', right: false, first: 'dancing' });
  });

  it('is who looks the way the newest line says', () => {
    expect(moodsIn(chat(met({ mood: 'surprised' })))).toEqual({ stranger: 'surprised', friend: 'listening' });
    expect(moodsIn(chat(...FRIEND, mine(), met({ who: 'friend', mood: 'laughing' })))).toEqual({ stranger: 'listening', friend: 'laughing' });
    expect(moodsIn(chat())).toEqual({ stranger: 'talking', friend: 'listening' });
  });
});

describe('what the screen says', () => {
  const none = eveningOf(chat(met({})), PLOY), all = eveningOf(chat(...ALL), PLOY), there = eveningOf(chat(...FRIEND), PLOY);
  it('is what there is to do, and who knows what', () => {
    expect(barNote(there, PLOY, false)).toBe('Tell Mali what you remember about Ploy.');
    expect(barNote({ ...there, told: Object.fromEntries(FACTS.map((f) => [f, { what: 'x', right: true }])) }, PLOY, true)).toBe('Mali knows all about Ploy.');
    expect(barNote({ ...there, told: { work: { what: 'a nurse', right: true } } }, PLOY, true)).toBe('You told Mali 1 of 5 things.');
    expect(barNote({ ...there, told: Object.fromEntries(FACTS.slice(1).map((f) => [f, { what: 'x', right: true }])) }, PLOY, false)).toBe('One thing left: say her name.');
    expect(barSaid(none, PLOY)).toBe('Someone new at the bar. What you know: nothing yet.');
    expect(barSaid(all, PLOY)).toBe("Ploy at the bar. What you know: From: Chiang Mai. Work: a nurse. Loves: singing. Can't stand: spicy food.");
    expect(barSaid(there, PLOY)).toBe('Ploy and Mali at the bar. What Mali knows: nothing yet.');
  });

  it('says whose a glass is, by name only once the learner has it', () => {
    expect((['learner', 'stranger', 'friend'] as const).map((g) => inGlass(all, PLOY, g).whose)).toEqual(['your', "Ploy's", "Mali's"]);
    expect([inGlass(none, PLOY, 'stranger').whose, inGlass(none, { ...PLOY, back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [] } }, 'stranger').whose]).toEqual(['her', 'her']);
  });

  it('goes with who is there to say it to', () => {
    expect([trayTitle('from', none, PLOY), trayTitle('from', there, PLOY), trayTitle('name', there, { ...PLOY, gender: 'male' })]).toEqual(["Ask where they're from", "Say where she's from", 'Say his name']);
    expect([waysLabel('hates', none, PLOY), waysLabel('loves', there, PLOY)]).toEqual(["Ways to ask what they can't stand", 'Ways to say what she loves']);
    expect([introduceLabel(all, PLOY), introduceLabel(none, PLOY)]).toEqual(['Introduce Ploy to Mali', 'Introduce her to Mali']);
    expect([heardTitle(none, PLOY), heardTitle(all, PLOY), heardLabel(horse)]).toEqual(['What they know about you', 'What Ploy knows about you', 'Pet: a horse']);
    expect([whoAnswers(chat(met({})), PLOY), whoAnswers(chat(...FRIEND), PLOY)]).toEqual(['Someone new', 'Ploy or Mali']);
    expect([askLabel('work', there, PLOY), askLabel('work', { ...there, known: new Set() }, PLOY)]).toEqual(['Forgot? Ask her again.', "You didn't find this out. Ask her now."]);
  });
});

describe('what the server is sent', () => {
  it('is who she is and where things stand before the next line', () => {
    const sent = meetingSent(chat(met({}), mine(), met({ told: ['from'], heard: [horse] }), mine()), PLOY);
    expect(sent).toMatchObject({ things: 5, meeting: { name: 'Ploy', spelled: 'พลอย', work: 'a nurse', here: 'no', soon: false, known: ['from'], heard: [{ about: 'pet', what: 'a horse' }], told: [] } });
    expect(meetingSent(chat(...ALL), PLOY).meeting.here).toBe('now');
    expect(meetingSent(chat(...FRIEND, mine()), PLOY).meeting.here).toBe('yes');
    expect(meetingSent(chat(...Array.from({ length: 16 }, () => [met({}), mine()]).flat()), PLOY).meeting.soon).toBe(true);
    const asked = meetingSent(chat(...FRIEND, mine(), met({ told: ['loves'] }), mine(), met({ introduced: [{ fact: 'work', what: 'a doctor', right: false }] }), mine()), PLOY);
    expect(asked.meeting.told).toEqual([{ fact: 'work', what: 'a doctor', right: false }]);
  });

  it('is what she understood and what the friend never heard, for the feedback', () => {
    const lines = [...ALL.slice(0, 2), met({ told: [...FACTS], heard: [horse] }), mine(), met({ heard: [{ ...dog, fixed: true }] }), met({ who: 'friend' }), mine(), met({ who: 'friend', introduced: FACTS.slice(0, 3).map((fact) => ({ fact, what: 'x', right: true })) })];
    expect(meetingAnswer(chat(...lines), PLOY)).toEqual({ shows: ['pet: a horse, until the learner put it right: a dog'], off: ['Ploy loves singing.', "Ploy can't stand spicy food."] });
    expect(meetingAnswer(chat(...ALL), PLOY).off).toEqual([]);
    expect(FACTS.map((f) => factSaid(PLOY, f))).toEqual(['This is Ploy.', 'Ploy is from Chiang Mai.', 'Ploy is a nurse.', 'Ploy loves singing.', "Ploy can't stand spicy food."]);
  });
});

describe('how it went', () => {
  const told = (fact: (typeof FACTS)[number], what = 'x', right = true) => met({ who: 'friend', introduced: [{ fact, what, right }] });
  it('is who was introduced, each thing in the learner’s words, and what they have in common', () => {
    const lines = [...FRIEND, ...FACTS.flatMap((f) => [mine(f), told(f)])];
    const went = wentAtBar(chat(...lines), PLOY, { lines: [{ index: 4, corrected: null, corrected_english: null, meant: 'This is Ploy.' }, { index: 8, corrected: 'พลอยเป็นพยาบาลครับ', corrected_english: 'Ploy is a nurse.', meant: '' }] as never });
    expect(went).toMatchObject({ title: 'You introduced Ploy to Mali', said: ['Neither of them can stand spicy food.'], heard: [], mixed: [] });
    expect(went.told.map((t) => [t.fact, t.line, t.english, t.notes])).toEqual([
      ['name', 'name', 'This is Ploy.', []], ['from', 'from', 'Ploy is from Chiang Mai.', []], ['work', 'พลอยเป็นพยาบาลครับ', 'Ploy is a nurse.', []], ['loves', 'loves', 'Ploy loves singing.', []], ['hates', 'hates', "Ploy can't stand spicy food.", []],
    ]);
  });

  it('says what was put right, asked for again and never told', () => {
    const lines = [...FRIEND, mine(), met({ introduced: [{ fact: 'work', what: 'a doctor', right: false }] }), mine('พยาบาล'), told('work', 'a nurse'), mine(), met({ told: ['from'] }), mine('เชียงใหม่'), told('from')];
    const went = wentAtBar(chat(...lines), PLOY, { lines: [], said: ['นี่พลอยครับ', 'พลอยชอบร้องเพลงครับ', 'พลอยไม่ชอบเผ็ดครับ'] });
    expect(went.said).toEqual(['You told Mali 2 of 5 things about her.']);
    expect(went.told.find((t) => t.fact === 'work')!.notes).toEqual(['You said “a doctor” first, and Ploy corrected you.']);
    expect(went.told.find((t) => t.fact === 'from')!.notes).toEqual(['You asked her again first.']);
    expect(went.told.find((t) => t.fact === 'loves')).toEqual({ fact: 'loves', line: 'พลอยชอบร้องเพลงครับ', english: 'Ploy loves singing.', notes: ["You didn't tell Mali this. You could say it like this."] });
  });

  it('is only who was met when it ended before the friend came', () => {
    const went = wentAtBar(chat(met({}), mine(), met({ told: ['name', 'from'] })), PLOY, { lines: [] });
    expect(went).toMatchObject({ title: 'You met Ploy', said: ['You found out 2 of 5 things about her.'], told: [] });
    expect(wentAtBar(chat(...ALL), PLOY, { lines: [] }).said).toEqual(['You found out all 5 things about her.']);
  });

  it('has the two words that were taken for each other', () => {
    const words = { heard: 'ม้า', heard_english: 'horse', meant: 'หมา', meant_english: 'dog' };
    const still = chat(met({}), mine(), met({ heard: [horse] })), fixed = chat(...still.lines, mine(), met({ heard: [{ ...dog, fixed: true }] }));
    expect(wentAtBar(still, PLOY, { lines: [], mixed: [{ number: 1, ...words }, { number: 5, ...words }] }).mixed).toEqual([{ heard: horse, words: [{ word: 'หมา', english: 'dog' }, { word: 'ม้า', english: 'horse' }], said: 'Ploy heard “horse”, not “dog”, and still thinks so.' }]);
    expect(wentAtBar(fixed, PLOY, { lines: [], mixed: [{ number: 1, ...words }] }).mixed[0]!.said).toBe('Ploy heard “horse” first. You corrected her.');
  });
});

describe('a line read back', () => {
  it('is as it was, and leaves out what this app doesn’t know', () => {
    const did = { who: 'friend', told: ['name'], heard: [{ ...dog, fixed: true }], introduced: [{ fact: 'work', what: 'a nurse', right: true }], mood: 'laughing' };
    expect(readMet(JSON.parse(JSON.stringify(did)))).toEqual(did);
    expect(readMet({ who: 'bartender', told: ['name', 'age'], heard: [{ about: 'pet' }, null], introduced: [{ fact: 'age', what: '30' }], mood: 'bored' })).toEqual({ who: 'stranger', told: ['name'], heard: [], introduced: [], mood: 'talking' });
    expect(readMet(undefined)).toEqual({ who: 'stranger', told: [], heard: [], introduced: [], mood: 'talking' });
  });
});

describe('someone they’ve met before', () => {
  /** A teacher now. */
  const AGAIN: Meeting = { ...PLOY, work: 'teacher', back: { at: 0, times: 1, wait: 0, was: { work: 'nurse' }, heard: [dog] } };
  const knew = (fact: (typeof FACTS)[number], right = true, what = 'x') => ({ fact, what, right });
  const start = [met({ recalled: [] }), mine()];
  const ready = [...start, met({ recalled: [knew('name'), knew('from'), knew('work')], told: ['work'] }), mine(), met({ recalled: [knew('loves')], told: ['hates'] })];
  const there = [...ready, met({ who: 'friend', recalled: [] })];

  it('starts with nothing filled in but what she remembers of the learner', () => {
    const now = eveningOf(chat(...start), AGAIN);
    expect([shownFacts(now), now.heard, bubblesOf(now, AGAIN)]).toEqual([[], [dog], {}]);
    expect(heardTitle(now, AGAIN)).toBe('What she remembers about you');
    expect(nameAbove(chat(...start), 0, AGAIN)).toBe("Someone you've met");
    expect(trayTitle('work', now, AGAIN)).toBe('What she does');
    expect(waysLabel('work', now, AGAIN)).toBe('Ways to ask what she does');
  });

  it('fills in with what the learner remembers, but what’s different only once it’s found out', () => {
    const now = eveningOf(chat(...start, met({ recalled: [knew('name'), knew('work'), knew('loves', false, 'dogs')] })), AGAIN);
    expect([...now.known]).toEqual(['name']);
    expect(now.recalled).toEqual({ name: { right: true }, work: { right: true }, loves: { right: false, first: 'dogs' } });
    expect(heardTitle(now, AGAIN)).toBe('What Ploy remembers about you');
    const found = eveningOf(chat(...ready), AGAIN);
    expect(bubblesOf(found, AGAIN).work).toEqual({ picture: factDrawing(AGAIN, 'work'), isNew: true });
    expect(bubblesOf(found, AGAIN).loves).not.toHaveProperty('isNew');
    expect(barSaid(found, AGAIN)).toContain('Work: a teacher, new.');
    expect(walkedIn(chat(...ready), AGAIN)).toBe(true);
    expect(introduceLabel(found, AGAIN)).toBe("Tell Mali what's new");
  });

  it('has only what’s new to tell the friend', () => {
    const now = eveningOf(chat(...there), AGAIN);
    expect(shownFacts(now)).toEqual(['name', 'from', 'loves', 'hates']);
    expect(barNote(now, AGAIN, false)).toBe("Tell Mali what's new with Ploy.");
    expect(trayTitle('work', now, AGAIN)).toBe('Say what she does now');
    const told = eveningOf(chat(...there, mine(), met({ who: 'friend', introduced: [knew('work')] })), AGAIN);
    expect(barNote(told, AGAIN, false)).toBe("Mali knows what's new with Ploy.");
    expect(barNote(now, AGAIN, true)).toBe("You didn't tell Mali everything that's new.");
    const two: Meeting = { ...AGAIN, back: { ...AGAIN.back!, was: { work: 'nurse', hates: 'shrimp' } } };
    expect(barNote(eveningOf(chat(...there), two), two, false)).toBe("Tell Mali what's new with Ploy.");
    expect(barNote(eveningOf(chat(...there, mine(), met({ who: 'friend', introduced: [knew('work')] })), two), two, false)).toBe("One thing left: say what she can't stand now.");
  });

  it('tells the server how things were and what’s been remembered', () => {
    expect(meetingSent(chat(...ready), AGAIN).meeting).toMatchObject({ work: 'a teacher', back: { was: [{ fact: 'work', what: 'a nurse' }], remembered: ['name', 'from', 'work', 'loves'] } });
    expect(meetingSent(chat(...FRIEND), PLOY).meeting).not.toHaveProperty('back');
    // What the friend knows from before was never said.
    expect(meetingSent(chat(...there), AGAIN).meeting.told).toEqual([]);
  });

  it('says what’s new as that', () => {
    expect(factSaid(AGAIN, 'work')).toBe('Ploy is a teacher now, and not a nurse anymore.');
    expect(factSaid({ ...AGAIN, back: { ...AGAIN.back!, was: { hates: 'shrimp' } } }, 'hates')).toMatch(/^Ploy can't stand .+ now\. Shrimp is fine\.$/);
    expect(factSaid(AGAIN, 'from')).not.toContain('now');
  });

  it('is read from what the server said, and not where it said nothing of it', () => {
    expect(readMet({ who: 'stranger', recalled: [{ fact: 'work', what: 'a nurse', right: true }, { fact: 'age', what: '30' }, null] })!.recalled).toEqual([knew('work', true, 'a nurse')]);
    expect(readMet({ who: 'stranger' })).not.toHaveProperty('recalled');
  });
});
