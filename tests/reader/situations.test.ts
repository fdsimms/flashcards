import { describe, expect, it } from 'vitest';
import type { Correction, SituationTurn } from '../../src/reader/api';
import { drawingOf } from '../../src/reader/picture/picture';
import {
  answered, bracketed, canFinish, canSend, conversationOf, finishedOf, lineParts, linesToCheck, needsSetup, openingText, readTurn, startAgain, startedBy, titleOf, tryAgain, withSetup, yourOpening, MAX_LINE, MAX_LINES, rehearsalOf, rehearsalParams, REHEARSAL_WORD_MAX, REHEARSAL_WORDS_MAX, PREPARED_LINE_MAX, PREPARED_MAX, startChat, startFriendChat, startPictureChat, withMine, withoutMine, withTheirs,
} from '../../src/reader/situations';
import { withLooked, withTries, withTriesHidden } from '../../src/reader/trying';

const roles = { you: 'a customer', them: 'the vendor', name: 'Noi', gender: 'female' as const };
const turn = (line: string, over: Partial<SituationTurn> = {}): SituationTurn =>
  ({ line, english: 'x', words: [], unknown: [], done: false, audio: null, ...over });

describe('a conversation', () => {
  it('takes its parts from the first turn and keeps them', () => {
    let chat = withTheirs(startChat('th', ' Ordering street food '), turn('รับอะไรดีคะ', { roles }));
    expect(chat.scene).toBe('Ordering street food');
    expect(chat.roles).toEqual(roles);
    chat = withMine(chat, '  ขอ   [mango]  ค่ะ ');
    chat = withTheirs(chat, turn('ได้ค่ะ', { roles: { ...roles, name: 'Other' }, done: true }));
    expect(chat.roles?.name).toBe('Noi');
    expect(chat.done).toBe(true);
    expect(conversationOf(chat)).toEqual({
      language: 'th',
      scene: 'Ordering street food',
      roles,
      lines: [{ speaker: 'them', text: 'รับอะไรดีคะ' }, { speaker: 'you', text: 'ขอ [mango] ค่ะ' }, { speaker: 'them', text: 'ได้ค่ะ' }],
    });
  });

  it('sends the corrections it brings back by id, and nothing about them with none', () => {
    const one: Correction = { id: 7, source: 'situations', name: 'Word order', written: 'a', corrected: 'b', note: '', at: '2026-12-20T10:00:00' };
    expect(conversationOf(withTries(startChat('th', 'x'), { sent: [one] })).earlier).toEqual([7]);
    expect(conversationOf(withTries(startFriendChat('th', [], false), { sent: [one] })).earlier).toEqual([7]);
    const none = conversationOf(withTries(startChat('th', 'x'), { sent: [] }));
    expect(none).not.toHaveProperty('earlier');
    expect(none).not.toHaveProperty('missing');
  });

  it('sends a word that was missing, and with the feedback what was looked up and checked off', () => {
    const one: Correction = { id: 7, source: 'situations', name: 'Word order', written: 'a', corrected: 'b', english: 'B.', note: '', at: '2026-12-20T10:00:00' };
    let chat = withTries(startChat('th', 'x'), { sent: [one, { ...one, id: 8 }], missing: { word: 'ปลาเผา', english: 'grilled fish', last: true } });
    chat = withLooked(withLooked(withTheirs(chat, turn('a', { roles, used: [] })), 8), 'word');
    chat = withTheirs(withMine(chat, 'ขอ'), turn('b', { used: [7, 8], used_word: false }));
    expect(conversationOf(chat)).toMatchObject({ missing: { word: 'ปลาเผา', english: 'grilled fish' } });
    expect(conversationOf(chat)).not.toHaveProperty('looked_up');
    expect(conversationOf(chat).missing).not.toHaveProperty('last');
    expect(finishedOf(chat, false)).toMatchObject({ earlier: [7, 8], looked_up: [8], checked_off: [7, 8] });
  });

  it('sends which of their lines asked the owner to say it again, so the server can cap them', () => {
    let chat = withTheirs(startChat('th', 'x'), turn('รับอะไรดีครับ', { roles }));
    chat = withTheirs(withMine(chat, 'กวนจ่าย'), turn('ขอโทษครับ พูดอีกทีได้ไหมครับ', { repeat: true }));
    chat = withTheirs(withMine(chat, 'ขอน้ำครับ'), turn('ได้ครับ', { repeat: false }));
    expect(conversationOf(chat).lines.map((l) => l.repeat)).toEqual([undefined, undefined, true, undefined, undefined]);
  });

  it('takes back the last line of the owner\'s to send again', () => {
    const chat = withMine(withTheirs(startChat('th', 'x'), turn('a', { roles })), 'ขอ');
    expect(withoutMine(chat)).toEqual({ chat: withTheirs(startChat('th', 'x'), turn('a', { roles })), text: 'ขอ' });
    expect(withoutMine(withTheirs(startChat('th', 'x'), turn('a')))).toBeNull();
    // A line that was typed says so to the server, and still does once it's put back in the box.
    const typed = withMine(startChat('es', 'x'), 'si', undefined, undefined, true);
    expect(conversationOf(typed).lines).toEqual([{ speaker: 'you', text: 'si', typed: true }]);
    expect(withoutMine(typed)?.typed).toBe(true);
  });

  it('sends only after their line, within the limits, until the scene is over', () => {
    const first = startChat('th', 'x');
    expect(canSend(first, 'ขอ')).toBe(false);
    const theirs = withTheirs(first, turn('a', { roles }));
    expect(canSend(theirs, ' ')).toBe(false);
    expect(canSend(theirs, 'ขอ')).toBe(true);
    expect(canSend(theirs, 'x'.repeat(MAX_LINE + 1))).toBe(false);
    expect(canSend(withMine(theirs, 'ขอ'), 'ขอ')).toBe(false);
    expect(canSend(withTheirs(theirs, turn('b', { done: true })), 'ขอ')).toBe(false);
    const long = { ...theirs, lines: Array.from({ length: MAX_LINES - 1 }, () => theirs.lines[0]) };
    expect(canSend(long, 'ขอ')).toBe(false);
  });

  it('finishes once the owner has said something', () => {
    const theirs = withTheirs(startChat('th', 'x'), turn('a', { roles }));
    expect(canFinish(theirs)).toBe(false);
    expect(canFinish(withMine(theirs, 'ขอ'))).toBe(true);
  });
});

describe('the learner starts', () => {
  const setup = { roles, opening: "You're at Noi's stall and want lunch." };

  it('waits for the scene to be set, then the first line is theirs to say', () => {
    const chat = startedBy(startChat('th', 'Buying fruit'), 'you');
    expect(needsSetup(chat)).toBe(true);
    expect(canSend(chat, 'สวัสดีครับ')).toBe(false);
    const set = withSetup(chat, setup);
    expect(needsSetup(set)).toBe(false);
    expect(yourOpening(set)).toBe(true);
    expect(openingText(set)).toBe(setup.opening);
    expect(canSend(set, 'สวัสดีครับ')).toBe(true);
    const said = withMine(set, 'สวัสดีครับ');
    expect(yourOpening(said)).toBe(false);
    expect(canSend(said, 'x')).toBe(false);
    expect(conversationOf(said)).toMatchObject({ roles, opening: setup.opening, lines: [{ speaker: 'you', text: 'สวัสดีครับ' }] });
    // The turn failed: the line comes back, and it's still theirs to say.
    expect(withoutMine(said)?.chat).toEqual(set);
  });

  it('can be handed to the other person, who knows what the learner was told', () => {
    const chat = startedBy(withSetup(startedBy(startChat('th', 'Buying fruit'), 'you'), setup), 'them');
    expect(yourOpening(chat)).toBe(false);
    expect(chat).not.toHaveProperty('starts');
    expect(conversationOf(chat)).toMatchObject({ roles, opening: setup.opening, lines: [] });
    expect(needsSetup(startChat('th', 'Buying fruit'))).toBe(false);
  });

  it('needs nothing set for Just talk or a scene done again', () => {
    const friend = startedBy(startFriendChat('th', [], false), 'you');
    expect(needsSetup(friend)).toBe(false);
    expect(yourOpening(friend)).toBe(true);
    expect(openingText(friend)).toBe('Mali picked up. Say hello and start with anything you like.');
    expect(conversationOf(friend)).not.toHaveProperty('opening');
    expect(titleOf(friend)).toBe('Just talk with Mali');
    const past = { language: 'th' as const, scene: 'Buying fruit', roles, last: [{ speaker: 'you' as const, text: 'a' }], before: ['It cost more.'] };
    const again = startedBy(startAgain(past), 'you');
    expect(needsSetup(again)).toBe(false);
    expect(openingText(again)).toBe('Say hello to Noi and start the conversation.');
    expect(openingText(startAgain({ ...past, opening: setup.opening }))).toBe(setup.opening);
    expect(titleOf(again)).toBe('Buying fruit');
    // Claude picks what's different with their first line, so last time goes along with the learner's.
    const said = withMine(again, 'b');
    expect(conversationOf(said).again).toEqual({ last: past.last, before: past.before, changed: '' });
    const answered = withTheirs(said, turn('c', { changed: 'No mangoes.' }));
    expect(conversationOf(withMine(answered, 'd')).again).toEqual({ last: [], before: [], changed: 'No mangoes.' });
  });
});

describe('trying again from a line', () => {
  const judged = (index: number, verdict: string, over = {}) => ({ index, verdict: verdict as never, corrected: 'ขอกุ้งครับ', note: '', corrected_english: "I'd like shrimp.", ...over });
  const one: Correction = { id: 7, source: 'situations', name: 'Word order', written: 'a', corrected: 'b', note: '', at: '2026-12-20T10:00:00' };
  let chat = withTheirs(withTriesHidden(withLooked(withTries(startChat('th', 'x'), { sent: [one], missing: { word: 'w', english: 'e' } }), 7)), turn('t0', { roles }));
  chat = withTheirs(withMine(chat, 'm1'), turn('t2'));
  chat = withTheirs(withMine(chat, 'm3'), turn('t4', { done: true }));

  it('goes back to just before it, with what was said and corrected there', () => {
    const again = tryAgain(chat, 3, { lines: [judged(1, 'right'), judged(3, 'wrong')] });
    expect(again?.lines).toEqual(chat.lines.slice(0, 3));
    expect(again).toMatchObject({ done: false, checkFrom: 3, retry: { from: 3, said: 'm3', corrected: 'ขอกุ้งครับ', english: "I'd like shrimp." } });
    expect(canSend(again!, 'y')).toBe(true);
    // The lines before it were checked, so there's nothing to finish until one more is said, and only that's asked about.
    expect(canFinish(again!)).toBe(false);
    const said = withMine(again!, 'new');
    expect([...linesToCheck(said)]).toEqual([[3, 'new']]);
    expect(conversationOf(said)).toMatchObject({ check_from: 3 });
    // What there was to try to say in it has had its turn.
    for (const key of ['earlier', 'missing', 'looked', 'triesHidden']) expect(said).not.toHaveProperty(key);
  });

  it('says only what was said for a line that was right or not looked at', () => {
    expect(tryAgain(chat, 1, { lines: [judged(1, 'right')] })?.retry).toEqual({ from: 1, said: 'm1' });
    expect(tryAgain(chat, 1, { lines: [] })?.retry).toEqual({ from: 1, said: 'm1' });
  });

  it('still has every line checked when nothing has been yet', () => {
    const again = tryAgain(chat, 3, null)!;
    expect(again).not.toHaveProperty('checkFrom');
    expect([...linesToCheck(withMine(again, 'new')).keys()]).toEqual([1, 3]);
    expect(conversationOf(again).earlier).toEqual([7]);
    expect(again).toMatchObject({ missing: { word: 'w' }, looked: [7], triesHidden: true });
    // In the middle of a second try, the lines before the first point stay checked.
    const second = tryAgain(chat, 1, { lines: [] })!;
    expect(tryAgain(withTheirs(withMine(second, 'a'), turn('b')), 1, null)?.checkFrom).toBe(1);
    // Going back past it makes the line said again one to check.
    const third = withMine(tryAgain(tryAgain(chat, 3, { lines: [] })!, 1, null)!, 'c');
    expect([...linesToCheck(third)]).toEqual([[1, 'c']]);
  });

  it('is for a line of the learner\'s only, their first included', () => {
    expect(tryAgain(chat, 2, null)).toBeNull();
    expect(tryAgain(chat, 9, null)).toBeNull();
    const started = withTheirs(withMine(startedBy(startFriendChat('th', [], false), 'you'), 'สวัสดี'), turn('b'));
    const again = tryAgain(started, 0, { lines: [] })!;
    expect(yourOpening(again)).toBe(true);
    expect(again.checkFrom).toBe(0);
    expect(conversationOf(again)).not.toHaveProperty('check_from');
  });
});

describe('brackets', () => {
  it('finds the English asked for', () => {
    expect(bracketed('ไม่ [too spicy] นะ [ ] ครับ [rice]')).toEqual(['too spicy', 'rice']);
  });
  it('splits a line into its own words and the asked-for ones', () => {
    expect(lineParts('ไม่ [too spicy] นะ')).toEqual([
      { text: 'ไม่ ', asked: false },
      { text: '[too spicy]', asked: true },
      { text: ' นะ', asked: false },
    ]);
    expect(lineParts('ครับ')).toEqual([{ text: 'ครับ', asked: false }]);
  });
});

describe('rehearsing a cram', () => {
  it('sends the words with the conversation, and only when there are some', () => {
    const chat = startChat('th', 'Ordering spicy food', undefined, ['สั่ง (to order)']);
    expect(conversationOf(chat).words).toEqual(['สั่ง (to order)']);
    expect(conversationOf(startChat('th', 'Ordering', undefined, [])).words).toBeUndefined();
    expect(conversationOf(startChat('th', 'Ordering')).words).toBeUndefined();
    // A rehearsal with no words is still a rehearsal, which is what offers to keep its corrections.
    expect(startChat('th', 'Ordering', undefined, []).words).toEqual([]);
    expect(startChat('th', 'Ordering').words).toBeUndefined();
    // Played again, the scene keeps its words (the screen starts the new chat from the old one's).
    expect(startChat(chat.language, chat.scene, chat.focus, chat.words).words).toEqual(['สั่ง (to order)']);
  });
  it('turns a cram into route parameters and back', () => {
    const params = rehearsalParams('th', ' Ordering spicy food ', [{ text: 'สั่ง', english: 'to order' }, { text: ' ', english: 'blank' }, { text: 'เผ็ด', english: 'spicy' }]);
    expect(params.id).toBe('situations');
    expect(rehearsalOf(params)).toEqual({ language: 'th', scene: 'Ordering spicy food', words: ['สั่ง (to order)', 'เผ็ด (spicy)'], partner: 'tutor', prepared: [] });
  });
  it("carries a cram's talking points to the tutor, tidied, and sends them only to a tutor", () => {
    const prepared = ['Topic: Race day', '  You ask:  ครูวิ่งไหมครับ ', ' ', 'x'.repeat(PREPARED_LINE_MAX + 1), ...Array.from({ length: PREPARED_MAX }, (_, i) => `Line ${i}`)];
    const back = rehearsalOf(rehearsalParams('th', 'Race day', [], undefined, prepared));
    expect(back?.prepared.slice(0, 2)).toEqual(['Topic: Race day', 'You ask: ครูวิ่งไหมครับ']);
    expect(back?.prepared).toHaveLength(PREPARED_MAX);
    expect('prepared' in rehearsalParams('th', 'x', [])).toBe(false);
    expect(rehearsalOf({ language: 'th', scene: 'x', prepared: '{' })?.prepared).toEqual([]);
    const lines = ['You ask: a'];
    expect(conversationOf(startChat('th', 'x', undefined, [], undefined, 'tutor', lines)).prepared).toEqual(lines);
    expect('prepared' in conversationOf(startChat('th', 'x', undefined, [], undefined, 'scene', lines))).toBe(false);
    expect('prepared' in startChat('th', 'x', undefined, [], undefined, 'tutor', [])).toBe(false);
  });
  it('keeps to what the server takes', () => {
    const many = Array.from({ length: REHEARSAL_WORDS_MAX + 4 }, (_, i) => ({ text: `w${i}`, english: `m${i}` }));
    expect(rehearsalOf(rehearsalParams('th', 'x', many))?.words).toHaveLength(REHEARSAL_WORDS_MAX);
    const long = rehearsalOf(rehearsalParams('th', 'y'.repeat(300), [{ text: 'a'.repeat(REHEARSAL_WORD_MAX), english: 'long' }, { text: 'ok', english: 'fine' }]));
    expect(long?.scene).toHaveLength(200);
    expect(long?.words).toEqual(['ok (fine)']);
  });
  it('is no rehearsal without a scene or a language Read & Listen plays, and ignores unreadable words', () => {
    expect(rehearsalOf({ language: 'th', words: '[]' })).toBeUndefined();
    expect(rehearsalOf({ scene: 'x', words: '[]' })).toBeUndefined();
    expect(rehearsalOf({ language: 'xx', scene: 'x' })).toBeUndefined();
    expect(rehearsalOf({ language: 'th', scene: 'x', words: '{' })).toEqual({ language: 'th', scene: 'x', words: [], partner: 'tutor', prepared: [] });
    expect(rehearsalOf({ language: 'th', scene: 'x', words: '[1,"a (b)",""]' })?.words).toEqual(['a (b)']);
  });

  it("carries a cram's register through a rehearsal and into the request, and sends none when it follows Settings", () => {
    const params = rehearsalParams('th', 'Dinner with Nok', [], 'casual');
    expect(rehearsalOf(params)?.register).toBe('casual');
    expect(rehearsalOf(rehearsalParams('th', 'Dinner with Nok', []))?.register).toBeUndefined();
    expect(rehearsalOf({ ...params, register: 'slang' })?.register).toBeUndefined();
    expect(conversationOf(startChat('th', 'Dinner', undefined, undefined, 'casual')).register).toBe('casual');
    expect('register' in conversationOf(startChat('th', 'Dinner'))).toBe(false);
  });

  it("rehearses with the learner's tutor unless the route asks for a scene, and sends it only then", () => {
    const params = rehearsalParams('th', 'Race day and my time', []);
    expect(rehearsalOf(params)?.partner).toBe('tutor');
    expect(rehearsalOf({ ...params, partner: 'scene' })?.partner).toBe('scene');
    expect(rehearsalOf({ ...params, partner: 'nonsense' })?.partner).toBe('tutor');
    expect(conversationOf(startChat('th', 'Race day', undefined, [], undefined, 'tutor')).partner).toBe('tutor');
    expect('partner' in conversationOf(startChat('th', 'Race day', undefined, [], undefined, 'scene'))).toBe(false);
    expect('partner' in conversationOf(startChat('th', 'Race day'))).toBe(false);
  });
});

describe('the learner\'s polite ending', () => {
  it('goes to the server for Thai only', () => {
    expect(conversationOf(startChat('th', 'Dinner'), 'kha').particle).toBe('kha');
    expect('particle' in conversationOf(startChat('th', 'Dinner'))).toBe(false);
    expect('particle' in conversationOf(startChat('pl', 'Dinner'), 'kha')).toBe(false);
  });
});

describe('Just talk', () => {
  it('starts with the friend as the roles and sends its memory with every turn', () => {
    const chat = startFriendChat('pl', ['You went to Kraków.'], true);
    expect(chat.roles?.name).toBe('Kasia');
    expect(conversationOf(chat)).toEqual({
      language: 'pl', scene: 'Catching up with Kasia', roles: { you: 'a friend', them: 'a friend', name: 'Kasia', gender: 'female' }, lines: [],
      partner: 'friend', remember: true, memory: ['You went to Kraków.'],
    });
  });

  it('sends no memory when there is none, and no friend for a scene', () => {
    expect(conversationOf(startFriendChat('pl', [], false))).toMatchObject({ partner: 'friend', remember: false });
    expect(conversationOf(startFriendChat('pl', [], false))).not.toHaveProperty('memory');
    expect(conversationOf(startChat('pl', 'x'))).not.toHaveProperty('partner');
  });
});

describe('their lines heard only', () => {
  const asked = withTheirs(startChat('th', 'x'), turn('เอาอะไรคะ'));

  it('show their text once the learner has answered them', () => {
    expect(answered(asked, 0)).toBe(false);
    const replied = withMine(asked, 'เอาข้าว');
    expect(answered(replied, 0)).toBe(true);
    const next = withTheirs(replied, turn('เผ็ดไหมคะ'));
    expect(answered(next, 0)).toBe(true);
    expect(answered(next, 2)).toBe(false);
  });

  it('show the last one when the conversation is over, since nothing answers it', () => {
    expect(answered(withTheirs(withMine(asked, 'เอาข้าว'), turn('ขอบคุณค่ะ', { done: true })), 2)).toBe(true);
  });
});

describe('a picture described', () => {
  const picture = { things: [{ thing: 'table' as const }, { thing: 'cat' as const, place: 'under' as const, of: 'table' as const, state: 'sleeping' as const }, { thing: 'dog' as const, state: 'sitting' as const }] };
  const begun = withTheirs(startPictureChat('th', picture), turn('ในรูปมีอะไรบ้าง', { draw: [] }));
  const told = withTheirs(withMine(begun, 'แมวนอนอยู่ใต้โต๊ะ'), turn('วาดแล้ว', { draw: [{ thing: 'table' }, { thing: 'cat', place: 'under', of: 'table', state: 'sleeping' }] }));

  it("is with the language's friend, who speaks first", () => {
    expect(begun.roles?.name).toBe('Mali');
    expect(titleOf(begun)).toBe('Tell Mali what you see');
    expect(conversationOf(begun)).not.toHaveProperty('partner');
    expect(conversationOf(startChat('th', 'x'))).not.toHaveProperty('picture');
  });

  it('never tells a turn what the picture shows, only how much there is and what has been drawn', () => {
    const sent = conversationOf(told).picture!;
    expect(sent.things).toBe(2);
    expect(sent.drawing!.map((d) => d.thing)).toEqual(['table', 'cat']);
    expect(sent).not.toHaveProperty('shows');
    expect(sent).not.toHaveProperty('off');
    expect(JSON.stringify(conversationOf(told))).not.toContain('dog');
  });

  it('tells the feedback what it shows and what the drawing has wrong', () => {
    expect(finishedOf(told, false).picture).toMatchObject({ things: 2, shows: ['The cat is sleeping under the table.', 'The dog is sitting on the floor.'], off: ['The dog is sitting on the floor.'] });
    expect(finishedOf(startChat('th', 'x'), false)).toEqual(conversationOf(startChat('th', 'x')));
    expect(finishedOf(startChat('th', 'x'), true)).toMatchObject({ partway: true });
  });

  it('keeps only what can be drawn from a turn, and refuses one from a server that has never heard of pictures', () => {
    expect(readTurn(begun, turn('วาดแล้ว', { draw: [{ thing: 'table' }, { thing: 'spaceship' as never }] })).draw).toEqual([{ thing: 'table' }]);
    expect(readTurn(begun, turn('ไม่เข้าใจ', { draw: [] })).draw).toEqual([]);
    expect(() => readTurn(begun, turn('สวัสดี'))).toThrow(/hasn't been updated for this yet/);
    const plain = turn('สวัสดี');
    expect(readTurn(startChat('th', 'x'), plain)).toBe(plain);
  });

  it('shows the friend the one thing asked about, and gives it back when the line was not sent', () => {
    const asked = withMine(told, 'อันนี้เรียกว่าอะไร', 'dog');
    expect(conversationOf(asked).lines.at(-1)).toEqual({ speaker: 'you', text: 'อันนี้เรียกว่าอะไร', about: 'dog' });
    expect(conversationOf(told).lines[1]).not.toHaveProperty('about');
    expect(withoutMine(asked)).toEqual({ chat: told, text: 'อันนี้เรียกว่าอะไร', about: 'dog' });
  });

  it('takes the drawing back too when a line is tried again', () => {
    expect(drawingOf(told, {})).toHaveLength(2);
    expect(drawingOf(tryAgain(told, 1, null)!, {})).toEqual([]);
  });
});

describe('the capitals in what the phone heard', () => {
  const heard = () => withMine(withTheirs(startChat('es', 'A bar'), turn('Hola', { roles })), 'Está en medio Del cuarto');

  it('lowers them in your line when the reply gives it back', () => {
    const chat = withTheirs(heard(), turn('Ah', { your_line: 'Está en medio del cuarto' }));
    expect(chat.lines[1]).toEqual({ speaker: 'you', text: 'Está en medio del cuarto' });
    expect(chat.lines[2]).not.toHaveProperty('turn.your_line');
  });

  it('leaves your line alone when more than capitals differ', () => {
    expect(withTheirs(heard(), turn('Ah', { your_line: 'Estoy en medio del cuarto' })).lines[1]).toEqual({ speaker: 'you', text: 'Está en medio Del cuarto' });
  });
});
