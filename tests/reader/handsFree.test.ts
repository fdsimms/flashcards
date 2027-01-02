import { describe, expect, it } from 'vitest';
import {
  cleared, closedByItself, englishStatus, fixing, handsFreeStatus, hearing, interrupted, joinLine, listen, MAX_FAILED, pause, replied, sending, sent, START, withEnding, withEnglish, WORKED_MS,
} from '../../src/reader/handsFree';

describe('the hands-free loop', () => {
  it('listens after their line, shows what it hears, and sends the line once it is finished', () => {
    let s = listen(START);
    expect(s.step).toBe('listening');
    s = hearing(s, 'Poproszę chleb');
    expect(s.line).toBe('Poproszę chleb');
    s = sending(s);
    expect(s.step).toBe('sending');
    // Closing the microphone can still change the last words.
    s = hearing(s, 'Poproszę chleb i bułkę');
    expect([s.step, s.line]).toEqual(['sending', 'Poproszę chleb i bułkę']);
    s = sent(s);
    expect([s.step, s.line, s.committed]).toEqual(['waiting', '', '']);
    expect(replied(s).step).toBe('theirs');
  });

  it('sends nothing when nothing was said, or when it is not the turn to', () => {
    expect(sending(listen(START)).step).toBe('listening');
    expect(sending({ ...START, line: 'tak' }).step).toBe('waiting');
  });

  it('shows the bar only while listening, and hands back the same state when nothing changed', () => {
    const s = hearing(listen(START), 'tak');
    expect(withEnding(s, false)).toBe(s);
    const ending = withEnding(s, true);
    expect(ending.ending).toBe(true);
    expect(withEnding(ending, false).ending).toBe(false);
    expect(sending(ending).ending).toBe(false);
    expect(withEnding(START, true)).toBe(START);
  });

  it('says to wait until the English microphone hears', () => {
    expect(englishStatus('ready')).toBe('One moment');
    expect(englishStatus('live')).toBe('Listening in English. Let go to add the word.');
    expect(englishStatus('finishing')).toBe('One moment');
  });

  it('puts an English word in brackets and goes on listening for the rest', () => {
    let s = hearing(listen(START), 'Poproszę chleb i');
    s = withEnglish(s, ' a donut ');
    expect([s.step, s.line, s.committed]).toEqual(['listening', 'Poproszę chleb i [a donut]', 'Poproszę chleb i [a donut]']);
    expect(hearing(s, 'proszę').line).toBe('Poproszę chleb i [a donut] proszę');
    // Nothing said in English: what came before it is kept for the microphone that opens again.
    expect(hearing(withEnglish(hearing(listen(START), 'chcę'), '  '), 'ciasto').line).toBe('chcę ciasto');
  });

  it('keeps what was said when it is paused, and Resume goes on from it', () => {
    let s = pause(withEnding(hearing(listen(START), 'ใช่ครับ อ่า'), true), 'tapped');
    expect([s.step, s.line, s.ending]).toEqual(['paused', 'ใช่ครับ อ่า', false]);
    s = listen(s);
    expect([s.step, s.line, s.paused]).toEqual(['listening', 'ใช่ครับ อ่า', undefined]);
    expect(hearing(s, 'นอนดึก').line).toBe('ใช่ครับ อ่า นอนดึก');
    // A line taken away to be fixed doesn't come back.
    expect(listen(fixing(s)).line).toBe('');
  });

  it('throws out what was heard on Clear, and listens again from empty', () => {
    const s = cleared(withEnding(closedByItself(hearing(listen(START), 'โย'), 60_000), true));
    expect([s.step, s.line, s.committed, s.ending]).toEqual(['listening', '', '', false]);
    expect(hearing(s, 'สวัสดี').line).toBe('สวัสดี');
    const quiet = cleared(pause(hearing(listen(START), 'โย'), 'silent'));
    expect([quiet.step, quiet.paused, listen(quiet).line]).toEqual(['paused', 'tapped', '']);
  });

  it('keeps what was said when a line is played in the middle of it', () => {
    const s = interrupted(hearing(listen(START), 'tak'));
    expect([s.step, listen(s).line]).toEqual(['theirs', 'tak']);
    expect(interrupted(START)).toBe(START);
  });

  it('goes on when iOS closes the microphone in the middle of a line', () => {
    let s = hearing(listen(START), 'Wczoraj byłem');
    s = closedByItself(s, 60_000);
    expect([s.step, s.line, s.committed]).toEqual(['listening', 'Wczoraj byłem', 'Wczoraj byłem']);
    expect(hearing(s, 'w kinie').line).toBe('Wczoraj byłem w kinie');
  });

  it('pauses itself when the microphone keeps closing at once, but not after long quiets', () => {
    let s = listen(START);
    for (let i = 0; i < 10; i++) s = closedByItself(s, WORKED_MS);
    expect([s.step, s.failed]).toEqual(['listening', 0]);
    for (let i = 1; i < MAX_FAILED; i++) {
      s = closedByItself(s, 200);
      expect([s.step, s.failed]).toEqual(['listening', i]);
    }
    s = closedByItself(s, 200);
    expect([s.step, s.paused, s.failed]).toEqual(['paused', 'stopped', 0]);
    // Words heard mean it was working.
    expect(closedByItself(hearing({ ...listen(START), failed: 2 }, 'tak'), 200).failed).toBe(0);
  });

  it('stays paused when their reply comes in while paused', () => {
    expect(replied(pause({ ...START, step: 'waiting' }, 'tapped')).step).toBe('paused');
  });

  it('says the first line is the learner\'s until they have said something', () => {
    expect(handsFreeStatus(listen(START), 'Ania', 5, true)).toBe('You start. Take your time.');
    expect(handsFreeStatus(listen(START), 'Ania', 'tap', true)).toBe("You start. Tap Send when you're done.");
    expect(handsFreeStatus(hearing(listen(START), 'tak'), 'Ania', 5, true)).toBe('Listening. Take your time.');
  });

  it('joins with one space and says where the loop is', () => {
    expect(joinLine(' a ', ' b ')).toBe('a b');
    expect(joinLine('', 'b')).toBe('b');
    expect(handsFreeStatus({ ...START, step: 'theirs' }, 'Ania', 5, false)).toBe('Ania is speaking');
    const s = hearing(listen(START), 'tak');
    expect(handsFreeStatus(s, 'Ania', 5, false)).toBe('Listening. Take your time.');
    expect(handsFreeStatus(s, 'Ania', 'tap', false)).toBe("Listening. Tap Send when you're done.");
    expect(handsFreeStatus(withEnding(s, true), 'Ania', 5, false)).toBe('Sending soon. Keep talking to add more.');
    expect(handsFreeStatus(pause(START, 'silent'), 'Ania', 5, false)).toMatch(/nothing was heard/);
    expect(handsFreeStatus(pause(s, 'silent'), 'Ania', 5, false)).toMatch(/long quiet/);
    for (const step of ['listening', 'sending', 'waiting'] as const) expect(handsFreeStatus({ ...START, step }, 'Ania', 5, false)).not.toMatch(/—/);
  });
});
