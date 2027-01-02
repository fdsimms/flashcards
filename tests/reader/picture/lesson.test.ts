import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { COUNTED, countedBy, type CountWord } from '../../../src/reader/picture/counted';
import { ALMOST, CHOICE, GAP, helpOffered, lastLesson, LESSON_LINES, makeLesson, nextTime, pageNow, readJudged, readMarks, readTutoring, settledIn, standsFor, standingOf, TOLD, tutorMood, withLesson, wordsWent, type Judged, type LessonMarks, type Tap, type Tutoring } from '../../../src/reader/picture/lesson';
import { canFinish, linesToCheck, readTurn, startPictureChat, withMine, withTheirs, type Chat } from '../../../src/reader/situations';
import { sentOf } from '../../../src/reader/picture/games';

/** Always the same draws, a different one each time it's asked. */
const steady = () => { let n = 0; return () => (n = (n * 7 + 3) % 10) / 10; };
const lesson = (marks: LessonMarks = {}) => makeLesson(marks, new Set(), steady());
const MET: LessonMarks = { ลูก: { at: 1, how: 'own' }, ใบ: { at: 1, how: 'help' }, แก้ว: { at: 1, how: 'own' } };
const turn = (did: Partial<Judged>): SituationTurn => ({ line: 'x', english: '', words: [], unknown: [], done: false, audio: null, game: 'lesson', did: { done: [], ...did } }) as unknown as SituationTurn;
const begin = (t: Tutoring): Chat => { const chat = startPictureChat('th', t); return withTheirs(chat, readTurn(chat, turn({ heard: 'other' }))); };
const say = (chat: Chat, did: Partial<Judged> & Pick<Judged, 'heard'>, tap?: Tap): Chat => { const said = withMine(chat, 'y', undefined, tap); return withTheirs(said, readTurn(said, turn(did))); };
const at = (chat: Chat) => standingOf(chat, chat.picture as Tutoring);
const word = (chat: Chat, i = 0): CountWord => COUNTED[at(chat).now.things[i]!.id].word;
const page = (chat: Chat, peeked = false) => pageNow(chat, chat.picture as Tutoring, peeked);
const offer = (chat: Chat) => helpOffered(at(chat), chat.picture as Tutoring);
/** To the first picture. */
const tried = (marks?: LessonMarks) => say(begin(lesson(marks)), { heard: 'right' });
/** Right answers until something's asked that `stop` is true of. */
const on = (chat: Chat, stop: (chat: Chat) => boolean): Chat => { let c = chat; for (let i = 0; i < 60 && !stop(c); i++) c = say(c, { heard: 'right' }); return c; };
const kindIs = (kind: string) => (chat: Chat) => at(chat).now.kind === kind;

describe('a word never learned', () => {
  it('is taught, never hinted at, whichever way it turns out not to be known', () => {
    for (const heard of ['almost', 'an', 'lost', 'hint'] as const) {
      const first = tried();
      expect(at(first).now).toMatchObject({ kind: 'try', target: -1, help: 0 });
      expect(offer(first)).toEqual({ label: "I don't know this one", tap: 'lost' });
      const met = say(first, { heard, thing: 0 });
      expect(at(met).now).toMatchObject({ kind: 'meet', target: 0, things: at(first).now.things });
      expect(page(met)).toEqual({ page: 'meet', word: word(first) });
      expect(offer(met)).toBeNull();
      // Said back, it's asked for with something else, the word still on the pad.
      const again = say(met, { heard: 'right' });
      expect(at(again).now).toMatchObject({ kind: 'again' });
      expect(word(again)).toBe(word(first));
      expect(at(again).now.things).not.toEqual(at(first).now.things);
      expect(page(again)).toMatchObject({ page: 'draw', words: [word(first)] });
    }
  });

  it('is said back twice at most, then comes round with something else', () => {
    const met = say(tried(), { heard: 'lost' }), once = say(met, { heard: 'almost', thing: 0 });
    expect(at(once).now.kind).toBe('meet');
    expect(at(say(once, { heard: 'almost', thing: 0 })).now.kind).toBe('again');
  });

  it("isn't taught when it's known after all", () => {
    const next = say(tried(), { heard: 'right' });
    expect(at(next).now.kind).toBe('try');
    expect(at(next).part).toBe(1);
  });
});

describe('a word that has been met', () => {
  it('has help a step at a time, then is told and asked for again later', () => {
    let chat = tried(MET);
    const said = ['มะม่วง', 'สาม', 'ใบ'], word0 = word(chat);
    expect(offer(chat)).toEqual({ label: 'Give me a hint', tap: 'hint' });
    chat = say(chat, { heard: 'almost', thing: 0, said });
    expect([at(chat).now.help, page(chat)]).toEqual([ALMOST, { page: 'said', said }]);
    chat = say(chat, { heard: 'almost', thing: 0, said });
    expect([at(chat).now.help, page(chat).page]).toEqual([GAP, 'gap']);
    chat = say(chat, { heard: 'lost' });
    expect([at(chat).now.help, page(chat).page]).toEqual([CHOICE, 'choice']);
    expect(offer(chat)).toEqual({ label: 'Just tell me', tap: 'hint' });
    chat = say(chat, { heard: 'hint' }, 'hint');
    expect([at(chat).now.help, page(chat).page, offer(chat)]).toEqual([TOLD, 'told', null]);
    chat = say(chat, { heard: 'right' });
    // It comes back with the words on the pad, and then from memory.
    const memories: CountWord[][] = [];
    while (at(chat).now.kind !== 'buy') { const { now } = at(chat); if (now.kind !== 'try') memories.push(now.things.map((d) => COUNTED[d.id].word)); chat = say(chat, { heard: 'right' }); }
    expect(memories[0]).toEqual([word0]);
    expect(memories.slice(1).flat()).toContain(word0);
  });

  it('is asked for once more before the market when it had to be told while practicing', () => {
    let chat = on(tried(MET), kindIs('memory'));
    const told = word(chat);
    chat = say(chat, { heard: 'an', thing: 0 });
    const asked: CountWord[][] = [];
    for (chat = say(chat, { heard: 'right' }); at(chat).now.kind !== 'buy'; chat = say(chat, { heard: 'right' })) asked.push(at(chat).now.things.map((d) => COUNTED[d.id].word));
    expect(asked.at(-1)).toEqual([told]);
  });

  it('goes straight to being told when อัน was said, which is understood and not a mistake', () => {
    expect(at(say(tried(MET), { heard: 'an', thing: 0 })).now.help).toBe(TOLD);
  });

  it('shows two to pick from in an order that says nothing', () => {
    for (const marks of [MET, { ...MET, ใบ: { at: 1, how: 'own' as const } }]) {
      const chat = say(say(tried(marks), { heard: 'lost' }), { heard: 'lost' }), now = page(chat);
      if (now.page !== 'choice') throw new Error(now.page);
      expect(now.words).toEqual([...now.words].sort());
      expect(now.words).toContain(word(chat));
    }
  });

  it('is left alone once it has been told and still is not right', () => {
    let chat = say(tried(MET), { heard: 'an', thing: 0 });
    chat = say(chat, { heard: 'almost', thing: 0 });
    expect(at(chat).now).toMatchObject({ kind: 'try', help: 0 });
  });
});

describe('two things at once', () => {
  const both = on(tried(MET), kindIs('memory'));
  it('keeps the one that was right, and helps with the other', () => {
    const chat = say(both, { heard: 'almost', thing: 1, done: [0], said: ['a'] });
    expect(at(chat).now).toMatchObject({ done: [0], target: 1, help: ALMOST });
    expect(at(say(chat, { heard: 'right' })).now.things).not.toEqual(at(both).now.things);
  });

  it('goes on once both are right, in one line or two', () => {
    const part = say(both, { heard: 'part', done: [1] });
    expect(at(part).now).toMatchObject({ done: [1], target: -1 });
    expect(at(say(part, { heard: 'right' })).used).toEqual(at(say(both, { heard: 'right' })).used);
  });

  it('puts the words back on the pad when asked, and that counts as help', () => {
    expect(offer(both)).toEqual({ label: 'Show me the words', tap: 'peek' });
    expect(page(both)).toMatchObject({ page: 'draw', words: [] });
    expect(page(both, true)).toMatchObject({ page: 'draw', words: at(both).now ? (both.picture as Tutoring).words : [] });
    const { how } = at(say(both, { heard: 'right' }, 'peek'));
    expect([how[word(both, 0)], how[word(both, 1)]]).toEqual(['help', 'help']);
  });
});

describe('a line that could not be made out', () => {
  it('has nothing put right until it is clear, and help comes at the third', () => {
    const first = tried(MET), lost = say(first, { heard: 'unsure', said: ['กาแฟ', 'สอง', 'แล้ว'], at: 2 });
    expect(page(lost)).toEqual({ page: 'heard', said: ['กาแฟ', 'สอง', 'แล้ว'], at: 2 });
    expect(at(lost).now).toEqual(at(first).now);
    expect(tutorMood(lost)).toBe('surprised');
    const stuck = (chat: Chat) => (sentOf(chat, chat.picture!) as unknown as { lesson: { stuck: boolean } }).lesson.stuck;
    const twice = say(lost, { heard: 'uncounted' });
    expect([first, lost, twice, say(twice, { heard: 'lost' })].map(stuck)).toEqual([false, false, true, false]);
  });
});

describe('the whole lesson', () => {
  it('goes through its parts in order and ends, all by itself when everything is right', () => {
    let chat = begin(lesson());
    const parts: number[] = [], kinds: string[] = [];
    for (let i = 0; i < 40; i++) { const s = at(chat); parts.push(s.part); kinds.push(s.now.kind); if (s.now.kind === 'bye') break; chat = say(chat, { heard: 'right' }); }
    expect(kinds).toEqual(['hello', 'try', 'try', 'try', 'memory', 'memory', 'buy', 'buy', 'yours', 'yours', 'bye']);
    expect(parts).toEqual([...parts].sort());
    expect(wordsWent(chat, chat.picture as Tutoring).map((w) => w.how)).toEqual(['own', 'own', 'own']);
  });

  it('never goes back a part, though a word is taught between two that are tried', () => {
    let chat = say(tried(), { heard: 'lost' });
    const parts: number[] = [];
    while (at(chat).now.kind !== 'bye') { parts.push(at(chat).part); chat = say(chat, { heard: 'right' }); }
    expect(parts).toEqual([...parts].sort());
  });

  it('ends within its lines however badly it goes', () => {
    for (const heard of ['lost', 'almost', 'an', 'hint', 'unsure'] as const) for (const marks of [{}, MET]) {
      let chat = begin(lesson(marks)), turns = 0;
      while (at(chat).now.kind !== 'bye' && turns < 60) {
        const { kind } = at(chat).now, free = ['hello', 'yours'].includes(kind), stuck = at(chat).quiet >= 2;
        chat = say(chat, free ? { heard: 'right' } : { heard: stuck ? 'lost' : heard, thing: 0 });
        turns++;
      }
      expect(chat.lines.length + 2, heard).toBeLessThanOrEqual(LESSON_LINES);
      expect(at(chat).now.kind).toBe('bye');
    }
  });

  it('asks for a word with something different each time', () => {
    const t = lesson();
    for (const draws of Object.values(t.things)) for (const [i, d] of draws.entries()) { expect(d).not.toEqual(draws[i + 1]); expect(d.count).toBeGreaterThan(1); expect(d.count).toBeLessThan(5); }
  });
});

describe('what the server is sent', () => {
  const sent = (chat: Chat) => (sentOf(chat, chat.picture!) as unknown as { game: string; lesson: { now: { kind: string; other: string }; after: Record<string, { kind: string; target: number; help: number; done: number[] }>; settled: number[]; met: boolean } });
  it('has where every answer leads, which is where the answer then goes', () => {
    const both = on(tried(MET), kindIs('memory'));
    const { game, lesson: { after, met } } = sent(both);
    expect([game, met]).toEqual(['lesson', true]);
    expect(Object.keys(after).sort()).toEqual(['almost:0/', 'almost:0/1', 'almost:1/', 'almost:1/0', 'an:0/', 'an:0/1', 'an:1/', 'an:1/0', 'hint', 'lost', 'right']);
    for (const [key, moment] of Object.entries(after)) {
      const [, heard, thing, done] = key.match(/^(\w+)(?::(\d)\/(.*))?$/)!;
      const next = say(both, { heard: heard as Judged['heard'], ...(thing ? { thing: Number(thing) } : {}), done: done ? done.split(',').map(Number) : [] });
      const { now } = sent(next).lesson;
      expect(now, key).toEqual(moment);
    }
  });

  it('has the other word only where there are two to pick from, and nothing after goodbye', () => {
    const chat = say(say(tried(MET), { heard: 'lost' }), { heard: 'lost' });
    expect(sent(chat).lesson.now.other).not.toBe('');
    expect(sent(tried(MET)).lesson.now.other).toBe('');
    expect(sent(on(tried(), kindIs('bye'))).lesson.after).toEqual({});
  });
});

describe('the feedback', () => {
  it('leaves out what was put right as it was said, and what a button said', () => {
    let chat = tried(MET);
    chat = say(chat, { heard: 'almost', thing: 0 });
    chat = say(chat, { heard: 'right' });
    chat = say(chat, { heard: 'lost' }, 'lost');
    chat = say(chat, { heard: 'right' });
    expect(settledIn(chat)).toEqual([3, 7]);
    expect([...linesToCheck(chat).keys()]).toEqual([1, 5, 9]);
  });
});

describe('the pad', () => {
  it('has the three words and what they count as she says goodbye', () => {
    expect(page(on(tried(), kindIs('bye')))).toMatchObject({ page: 'notes' });
  });
});

describe('what is kept for the next lesson', () => {
  it('is how each word went from memory, the ones that needed help first next time', () => {
    let chat = on(tried(), kindIs('memory'));
    const t = chat.picture as Tutoring, helped = word(chat);
    chat = say(chat, { heard: 'lost' });
    chat = say(on(chat, kindIs('yours')), { heard: 'right' });
    // Right by itself at the market, after the help.
    expect(wordsWent(chat, t).find((w) => w.word === helped)?.how).toBe('own');
    const marks = withLesson({}, say(tried(), { heard: 'lost' }), t, 7);
    expect(marks).toEqual({ ลูก: { at: 7, how: 'help' } });
    expect(withLesson(marks, { ...chat, checkFrom: 3 }, t, 9)).toBe(marks);
    const next = makeLesson({ ใบ: { at: 7, how: 'help' } }, new Set());
    expect(next).toMatchObject({ words: ['ใบ', 'ลูก', 'แก้ว'], known: ['ใบ'], helped: ['ใบ'], met: true });
  });

  it('is said on the start screen and at the end, only for what needed help', () => {
    expect(lastLesson({})).toBeUndefined();
    expect(lastLesson({ ลูก: { at: 1, how: 'own' }, ใบ: { at: 1, how: 'help' } })).toBe('Last time you needed help with ใบ.');
    expect(lastLesson({ ลูก: { at: 1, how: 'help' }, ใบ: { at: 1, how: 'help' }, แก้ว: { at: 1, how: 'help' } })).toBe('Last time you needed help with ลูก, ใบ and แก้ว.');
    const helped = say(tried(), { heard: 'lost' });
    expect(nextTime(helped, helped.picture as Tutoring)).toMatch(/^Two .+, three .+/);
    const own = on(tried(), kindIs('bye'));
    expect(nextTime(own, own.picture as Tutoring)).toBeUndefined();
  });

  it('starts with things whose Thai is known', () => {
    for (let i = 0; i < 10; i++) expect(makeLesson({}, new Set(['hat'])).things.ใบ[0]!.id).toBe('hat');
  });

  it('has one thing whose Thai is new among them, and not first', () => {
    const own = countedBy('ใบ').slice(0, 2), known = new Set(own.map((id) => COUNTED[id].name));
    for (let i = 0; i < 10; i++) {
      const ids = makeLesson({}, known).things.ใบ.map((t) => t.id);
      expect(known.has(COUNTED[ids[0]!].name)).toBe(true);
      expect(ids.slice(0, 3).filter((id) => !known.has(COUNTED[id].name))).toHaveLength(1);
    }
  });

  it('never shows the thing asked about beside one of two words', () => {
    for (const id of countedBy('แก้ว')) expect(standsFor('แก้ว', id)).not.toBe(id);
  });

  it('can be finished though everything was put right as it was said', () => {
    const chat = say(tried(), { heard: 'lost' }, 'lost');
    expect(canFinish(chat)).toBe(true);
    expect(canFinish(begin(lesson()))).toBe(false);
  });

  it('is read back, leaving out what is not it', () => {
    expect(readMarks({ ใบ: { at: 7, how: 'help' }, ลูก: { at: 7 }, x: { at: 1, how: 'own' } })).toEqual({ ใบ: { at: 7, how: 'help' } });
    expect(readMarks('no')).toEqual({});
    const t = lesson(MET);
    expect(readTutoring(JSON.parse(JSON.stringify(t)))).toEqual(t);
    expect(readTutoring({ ...t, words: ['ตัว'] })).toBeUndefined();
    expect(readTutoring({ ...t, things: { ลูก: [] } })).toBeUndefined();
    expect(readJudged({ heard: 'almost', done: [0, 'x'], thing: 1, said: ['a', 2], at: -1 })).toEqual({ heard: 'almost', done: [0], thing: 1, said: ['a'] });
    expect(readJudged(undefined)).toEqual({ heard: 'other', done: [] });
  });
});
