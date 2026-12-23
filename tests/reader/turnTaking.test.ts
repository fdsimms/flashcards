import { describe, expect, it } from 'vitest';
import { barMs, hearLevel, hearWords, LEVEL_EVERY_MS, newTurn, SOUND_ONLY_MS, START_MAX_MS, START_MS, TAP_QUIET_MS, turnNow, type Ear, type SendAfter, type Turn } from '../../src/reader/turnTaking';

const QUIET_ROOM = -1;
const VOICE = 5;

/** A microphone to talk into: `at` moves the clock on with one loudness, `say` changes the words. */
function mic(o: { sendAfter?: SendAfter; noise?: number } = {}) {
  let now = 1_000_000;
  let ear: Ear = newTurn(now);
  let line = '';
  const seen: { at: number; turn: Turn }[] = [];
  const turn = () => turnNow(ear, now, { line, sendAfter: o.sendAfter ?? 5 });
  const began = now;
  const run = (ms: number, level: (i: number) => number) => {
    for (let t = 0, i = 0; t < ms; t += LEVEL_EVERY_MS, i++) {
      now += LEVEL_EVERY_MS;
      ear = hearLevel(ear, level(i), now);
      seen.push({ at: now - began, turn: turn() });
    }
    return turn();
  };
  return {
    seen,
    turn,
    say: (words: string) => { line = words; ear = hearWords(ear, now); },
    /** Talking: a voice with the gap after each syllable that real speech has. */
    talk: (ms: number, level = VOICE) => run(ms, (i) => (i % 4 === 3 ? o.noise ?? QUIET_ROOM : level)),
    hum: (ms: number, level = VOICE) => run(ms, () => level),
    quiet: (ms: number) => run(ms, () => o.noise ?? QUIET_ROOM),
    levels: (ms: number, level: (i: number) => number) => run(ms, level),
    nextTurn: () => { ear = newTurn(now, ear); line = ''; },
  };
}

describe('when a hands-free turn is over', () => {
  it('stays open through a two-second gap, where iOS would have ended it', () => {
    const m = mic();
    m.quiet(500);
    m.talk(1000);
    m.say('ใช่ครับ');
    expect(m.quiet(1900)).toBe('open');
    m.talk(800);
    m.say('ใช่ครับ เมื่อคืนผมนอนดึก');
    expect(m.quiet(1900)).toBe('open');
  });

  it('shows the bar after 2 seconds of quiet and sends after 5', () => {
    const m = mic();
    m.quiet(300);
    m.talk(1000);
    m.say('ใช่ครับ');
    expect(m.quiet(1700)).toBe('open');
    expect(m.quiet(600)).toBe('ending');
    expect(m.quiet(2300)).toBe('ending');
    expect(m.quiet(700)).toBe('send');
  });

  it.each([[3, 1200], [5, 2000], [8, 3200]] as const)('waits %i seconds when Settings says so', (sendAfter, bar) => {
    expect(sendAfter * 1000 - barMs(sendAfter)).toBe(bar);
    const m = mic({ sendAfter });
    m.say('tak');
    expect(m.quiet(bar - 200)).toBe('open');
    expect(m.quiet(400)).toBe('ending');
    expect(m.quiet(sendAfter * 1000 - bar - 400)).toBe('ending');
    expect(m.quiet(400)).toBe('send');
  });

  it('counts "อ่า" as talking though the words never show it, and starts the wait again from it', () => {
    const m = mic();
    m.quiet(300);
    m.talk(1000);
    m.say('ใช่ครับ');
    expect(m.quiet(3500)).toBe('ending');
    expect(m.hum(500)).toBe('open');
    expect(m.quiet(1500)).toBe('open');
    expect(m.quiet(3000)).toBe('ending');
    expect(m.quiet(1000)).toBe('send');
  });

  it('takes a quiet hum too, 15 dB over the room', () => {
    const m = mic();
    m.say('ใช่ครับ');
    m.quiet(3000);
    expect(m.hum(500, QUIET_ROOM + 3)).toBe('open');
  });

  it('is not held open by a knock or a tap on the phone', () => {
    const m = mic();
    m.say('ใช่ครับ');
    m.quiet(3000);
    expect(m.hum(100, 8)).toBe('ending');
    expect(m.quiet(1900)).toBe('send');
  });

  it('learns a steady noise, so quiet in a noisy room is still quiet', () => {
    const m = mic({ noise: 3 });
    m.quiet(1000);
    m.talk(1500, 7);
    m.say('ใช่ครับ');
    expect(m.quiet(1500)).toBe('open');
    expect(m.quiet(4000)).toBe('send');
  });

  it('goes by words where the noise never settles: sound alone holds a turn for 8 seconds at most', () => {
    const m = mic();
    const street = (i: number) => [1, 6, 7, 6, 7, 6, 6, 7, 6, 6][i % 10];
    m.levels(3000, street);
    m.say('ใช่ครับ');
    expect(m.levels(SOUND_ONLY_MS, street)).not.toBe('send');
    expect(m.levels(5200, street)).toBe('send');
  });

  it('goes by words alone when the microphone gives no loudness', () => {
    let ear = newTurn(0);
    ear = hearWords(ear, 1000);
    expect(turnNow(ear, 5900, { line: 'tak', sendAfter: 5 })).toBe('ending');
    expect(turnNow(ear, 6000, { line: 'tak', sendAfter: 5 })).toBe('send');
    expect(hearLevel(ear, Number.NaN, 2000)).toBe(ear);
  });

  it('never sends by itself when only Send does, and rests after a long quiet', () => {
    const m = mic({ sendAfter: 'tap' });
    m.say('ใช่ครับ');
    expect(m.quiet(TAP_QUIET_MS - 1000)).toBe('open');
    expect(m.quiet(1500)).toBe('rest');
    expect(m.seen.some((s) => s.turn === 'send' || s.turn === 'ending')).toBe(false);
  });
});

describe('going on with a line kept from before a pause', () => {
  it('waits for more to be said, however long the line already is', () => {
    const kept = { line: 'เมื่อคืนผม', sendAfter: 5 as const };
    let ear = newTurn(0, newTurn(0));
    expect(turnNow(ear, START_MS - 1, kept)).toBe('open');
    expect(turnNow(ear, START_MS, kept)).toBe('rest');
    ear = hearWords(ear, 10_000);
    expect(turnNow(ear, 13_000, kept)).toBe('ending');
    expect(turnNow(ear, 15_000, kept)).toBe('send');
  });
});

describe('before anything is said', () => {
  it('gives half a minute to start, and starts it again from a sound', () => {
    const m = mic();
    expect(m.quiet(START_MS - 1000)).toBe('open');
    expect(m.hum(500)).toBe('open');
    expect(m.quiet(START_MS - 1000)).toBe('open');
    expect(m.quiet(2000)).toBe('rest');
  });

  it('does not send a line that is only thinking sounds', () => {
    const m = mic();
    m.talk(600);
    m.say('อ่า');
    expect(m.quiet(10_000)).toBe('open');
    m.say('อ่า ใช่ครับ');
    expect(m.quiet(5200)).toBe('send');
  });

  it('stops in the end somewhere that is never quiet', () => {
    const m = mic();
    const street = (i: number) => (i % 10 === 0 ? 1 : 7);
    expect(m.levels(START_MAX_MS - 1000, street)).toBe('open');
    expect(m.levels(1500, street)).toBe('rest');
  });

  it('begins each turn afresh but remembers the room', () => {
    const m = mic({ noise: 3 });
    m.quiet(2000);
    m.say('tak');
    expect(m.quiet(6000)).toBe('send');
    m.nextTurn();
    expect(m.turn()).toBe('open');
    m.say('nie');
    expect(m.quiet(5200)).toBe('send');
  });
});
