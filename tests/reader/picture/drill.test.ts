import { describe, expect, it } from 'vitest';
import type { SituationTurn } from '../../../src/reader/api';
import { NOTHING_SINCE } from '../../../src/reader/carryOn';
import { DRILL_LINES, drillFocus, drillHelp, drillMood, drillPage, drillPageSaid, keepRounds, LINES_SENT, neededHelp, nextRound, partsOf, readDrill, readDrilled, saidIt, sentencesSaid, standingOf, useLabel, usesWent, wantsMore, withMore, withMoreSince, type Drill, type Drilled } from '../../../src/reader/picture/drill';
import { answersGame, gameOf, pastTitle, readPicture, rolesIn } from '../../../src/reader/picture/games';
import { readChat } from '../../../src/reader/pastConversations';
import { canFinish, conversationOf, linesToCheck, mostLines, readTurn, startPictureChat, tryAgain, withMine, withTheirs, type Chat } from '../../../src/reader/situations';
import { drill, round, use } from '../../support/drills';

const turn = (did: Partial<Drilled>, more: object = {}) => ({ line: 'ค่ะ', english: 'Yes.', words: [], unknown: [], done: false, audio: null, game: 'drill', did: { heard: 'right', asks: null, help: 0, tries: 0, how: '', fixed: null, ...did }, ...more }) as unknown as SituationTurn;
const hers = (chat: Chat, did: Partial<Drilled>, more?: object) => withTheirs(chat, readTurn(chat, turn(did, more)));
const say = (chat: Chat, did: Partial<Drilled>, more?: object) => hers(withMine(chat, 'ตอบ'), did, more);
const its = (chat: Chat) => chat.picture as Drill;
const start = (d = drill()): Chat => hers(startPictureChat('th', d), { heard: 'start', asks: 0 });
/** Answers as the server does, each line going as `hows` says, until they run out. */
const through = (hows: ('own' | 'help' | 'missed')[], d = drill()): Chat => hows.reduce((c, how) => say(c, { how, asks: nextRound(standingOf(c), its(c)) }), start(d));

describe('a drill', () => {
  it('asks each round in its turn, and brings one that needed help back a little later', () => {
    const s = standingOf(through(['own', 'help', 'own']));
    expect(s.done).toEqual([{ id: 0, how: 'own' }, { id: 1, how: 'help' }, { id: 2, how: 'own' }]);
    expect(s.now).toBe(3);
    expect(nextRound(s, drill())).toBe(4);
    // Three others come first.
    expect(standingOf(through(['own', 'help', 'own', 'own', 'own'])).now).toBe(1);
    expect(standingOf(through(['own', 'help', 'own', 'own', 'own', 'own'])).now).toBe(5);
    // It comes back once, however it goes then.
    const over = through(['own', 'help', 'own', 'own', 'own', 'own', 'help']);
    expect(standingOf(over)).toMatchObject({ now: null, over: true });
  });

  it('asks the last one that needed help again at the end, though it was only just done', () => {
    const c = through(['own', 'own', 'own', 'own', 'own', 'missed']);
    expect(standingOf(c).now).toBeNull();
    expect(nextRound({ done: [{ id: 0, how: 'own' }, { id: 1, how: 'help' }], now: 2 }, { rounds: drill().rounds.slice(0, 3), length: 5 })).toBe(1);
  });

  it('goes on from the oldest when more rounds are late, and only for one that goes on', () => {
    const d = drill({ length: 'stop' }), c = through(['own', 'own', 'own', 'own', 'own'], d);
    expect(nextRound(standingOf(c), d)).toBe(0);
    expect(nextRound(standingOf(c), drill())).toBeNull();
    expect([wantsMore(start(d), d), wantsMore(say(start(d), { how: 'own', asks: 1 }), d), wantsMore(say(start(d), { how: 'own', asks: 1 }), drill())]).toEqual([false, true, false]);
    const more = withMore(d, { rounds: [round('done', 6)], drawings: { fan: 'x' } });
    expect([more.rounds.length, more.drawings]).toEqual([7, { fan: 'x' }]);
    expect(nextRound(standingOf(c), more)).toBe(6);
  });

  it('keeps rounds that came while a line was being answered', () => {
    const d = drill({ length: 'stop' }), sent = start(d), now = { picture: withMore(d, { rounds: [round('done', 6)], drawings: {} }) };
    expect(its(withMoreSince(sent, now)).rounds).toHaveLength(7);
    expect(withMoreSince(sent, { picture: d })).toBe(sent);
  });

  it('is sent with the round being answered, the next one and the newest lines', () => {
    const c = withMine(through(['own', 'own', 'own']), 'ตอบ'), sent = conversationOf(c, 'khrap');
    expect(sent.lines).toHaveLength(LINES_SENT);
    expect(sent.picture).toMatchObject({ game: 'drill', drill: { title: 'แล้ว', help: 0, turn: 3, now: { id: 3, word: 'แล้ว', use: 'not anymore, as in nomore แล้ว (English nomore)', answer: { thai: 'ตอบ 3' } }, then: { id: 4 } } });
    expect(conversationOf(startPictureChat('th', drill()), 'khrap').picture).toMatchObject({ drill: { now: null, then: { id: 0 } } });
  });

  it('is with the tutor, and needs a server that knows it', () => {
    expect([gameOf(drill()), rolesIn(drill(), 'th').name, mostLines(start())]).toEqual(['drill', 'Pim', DRILL_LINES]);
    expect(pastTitle(start(), drill())).toBe('Drill: แล้ว');
    expect([answersGame(drill(), { did: {}, game: 'drill' }), answersGame(drill(), { did: {} })]).toEqual([true, false]);
  });

  it('has nothing for the feedback to check, since she went over each line', () => {
    const c = through(['own', 'help']);
    expect(linesToCheck(c).size).toBe(0);
    expect([canFinish(start()), canFinish(c)]).toEqual([false, true]);
    expect(NOTHING_SINCE.lines).toEqual([]);
  });
});

describe('the notepad', () => {
  const cue = { drawing: 'rice-plate', word: '', english: '' };
  it('says what to do, then how the use is said, then the sentence', () => {
    const d = drill({ rounds: [round('done', 0, { kind: 'picture', cues: [cue] }), round('done', 1)] }), c = start(d);
    expect(drillPage(startPictureChat('th', d), d)).toEqual({ page: 'title' });
    expect(drillPage(c, d)).toEqual({ page: 'ask', tell: 'Tell 0', cues: [cue], kind: 'picture' });
    expect(drillHelp(c)).toEqual({ label: 'Give me a hint', tap: 'hint' });
    const shown = say(c, { heard: 'hint', asks: 0, help: 1 });
    expect(drillPage(shown, d)).toMatchObject({ page: 'like', use: { key: 'done' }, cues: [cue] });
    expect(drillHelp(shown)?.label).toBe('Just tell me');
    const told = say(shown, { heard: 'hint', asks: 0, help: 2 });
    expect(drillPage(told, d)).toMatchObject({ page: 'told', words: [{ text: 'ตอบ 0' }] });
    expect(drillHelp(told)).toBeNull();
    // The learner's own sentence put right, and the words as the server split them.
    expect(drillPage(say(shown, { asks: 0, help: 2, fixed: { thai: 'ของผม', english: 'Mine' } }), d)).toMatchObject({ words: [{ text: 'ของผม' }] });
    expect(drillPage(say(shown, { asks: 0, help: 2 }, { pad: [{ text: 'ตอบ', gloss: 'to answer' }] }), d)).toMatchObject({ words: [{ text: 'ตอบ', gloss: 'to answer' }] });
  });

  it('is read out as it is', () => {
    const d = drill({ rounds: [round('done', 0, { cues: [cue, { drawing: '', word: 'นอน', english: 'sleep' }] })] });
    expect(drillPageSaid(drillPage(start(d), d), d)).toBe('On the notepad: Tell 0. A drawing: rice plate, then นอน.');
    expect(drillPageSaid({ page: 'title' }, d)).toBe('On the notepad: แล้ว, already; now.');
    expect(drillPageSaid({ page: 'over', said: 1 }, d)).toBe('On the notepad: You said it in 1 sentence.');
    expect(saidIt(24)).toBe('You said it in 24 sentences.');
  });

  it('has a bar for each use and one for them mixed', () => {
    const at = (c: Chat) => partsOf(c, its(c));
    expect(useLabel({ means: "it's so now, and wasn't before" })).toBe("It's so now");
    expect(at(start())).toEqual([{ name: 'Already', done: 0, now: true }, { name: 'Not anymore', done: 0, now: false }, { name: 'Both', done: 0, now: false }]);
    expect(at(through(['help', 'own', 'own']))).toEqual([{ name: 'Already', done: 1, now: false }, { name: 'Not anymore', done: 0.5, now: true }, { name: 'Both', done: 0, now: false }]);
    // A round that comes back doesn't take it back to its own part.
    expect(at(through(['help', 'own', 'own', 'own', 'own', 'own'])).map((p) => p.now)).toEqual([false, false, true]);
    expect(at(through(['own', 'own', 'own', 'own', 'own', 'own'])).every((p) => p.done === 1 && !p.now)).toBe(true);
    expect(partsOf(start(drill({ uses: [use('done')] })), drill({ uses: [use('done')] })).at(-1)?.name).toBe('About you');
  });

  it('has her pleased after something right', () => {
    expect([drillMood(start()), drillMood(through(['own'])), drillMood(through(['missed']))]).toEqual(['talking', 'laughing', 'talking']);
  });
});

describe('how it went', () => {
  it('counts the sentences, and says of each use how it went the last time', () => {
    const c = through(['help', 'own', 'missed']), d = drill();
    expect(sentencesSaid(c)).toBe(2);
    expect(usesWent(c, d).map((u) => u.how)).toEqual(['own', 'help']);
    expect(neededHelp(c, d).map((u) => u.key)).toEqual(['nomore']);
    expect(usesWent(start(), d).map((u) => u.how)).toEqual([undefined, undefined]);
  });

  it('leads a talk to the word in as much as the server takes', () => {
    expect(drillFocus(drill())).toEqual({ title: 'แล้ว (already; now)', lead: 'done แล้ว: English done; nomore แล้ว: English nomore' });
    const long = drillFocus({ word: 'ก'.repeat(70), means: 'x'.repeat(60), uses: Array.from({ length: 8 }, (_, i) => use(`k${i}`, { english: 'e'.repeat(40) })) });
    expect([long.title.length, long.lead.length <= 160, long.lead.endsWith('e')]).toEqual([80, true, true]);
  });

  it('is kept with its conversation, whole or not at all', () => {
    const d = drill({ drawings: {} });
    expect(readPicture(JSON.parse(JSON.stringify(d)))).toEqual(d);
    expect(readDrill({ ...d, rest: undefined })?.rest).toEqual([]);
    expect([readDrill({ ...d, rounds: [...d.rounds, {}] }), readDrill({ ...d, uses: [] }), readDrill({ ...d, length: 7 })]).toEqual([undefined, undefined, undefined]);
    const c = through(['help', 'own']), kept = readChat(JSON.parse(JSON.stringify(c)));
    expect(kept && standingOf(kept)).toEqual(standingOf(c));
  });

  it('goes back to a round when a line of it is taken out', () => {
    const c = through(['own', 'own']), back = tryAgain(c, 1, null)!;
    expect(standingOf(back)).toMatchObject({ now: 0, done: [] });
  });

  it('reads what a server says, whatever is missing from it', () => {
    expect(readDrilled(null)).toEqual({ heard: 'other', asks: null, help: 0, tries: 0 });
    expect(readDrilled({ heard: 'right', asks: 2, help: 9, tries: 1, how: 'own', fixed: { thai: 'ก' } })).toEqual({ heard: 'right', asks: 2, help: 2, tries: 1, how: 'own', fixed: { thai: 'ก', english: '' } });
    expect(keepRounds([round('nomore', 1), round('done', 2, { mixed: true }), round('done', 3), round('gone', 4), {}], drill().uses).map((r) => r.tell)).toEqual(['Tell 3', 'Tell 1', 'Tell 2']);
  });
});

