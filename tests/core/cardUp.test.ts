import { describe, expect, it } from 'vitest';
import { cardUpHold, CLEAR_SETTLE_MS, whileNoCard } from '../../src/core/cardUp';

/** A clock run by hand: what was asked for later runs when `pass` is called. */
function timers() {
  const waiting: { f: () => void; ms: number }[] = [];
  return { later: (f: () => void, ms: number) => { waiting.push({ f, ms }); }, waiting, pass: () => { for (const t of waiting.splice(0)) t.f(); } };
}
const settled = async (p: Promise<unknown>) => { let done = false; void p.then(() => { done = true; }, () => { done = true; }); await new Promise((r) => setTimeout(r, 0)); return done; };

describe('cardUpHold', () => {
  it('is up until every review that raised it is over, and one over twice counts once', () => {
    const hold = cardUpHold();
    let cleared = 0;
    hold.onClear(() => { cleared++; });
    const a = hold.raise();
    const b = hold.raise();
    a(); a();
    expect([hold.isUp(), cleared]).toEqual([true, 0]);
    b();
    expect([hold.isUp(), cleared]).toEqual([false, 1]);
  });

  it('stops telling a listener that left', () => {
    const hold = cardUpHold();
    let cleared = 0;
    hold.onClear(() => { cleared++; })();
    hold.raise()();
    expect(cleared).toBe(0);
  });
});

describe('whileNoCard', () => {
  it('runs at once with no card up', async () => {
    const hold = cardUpHold();
    let runs = 0;
    await whileNoCard(hold, async () => { runs++; return true; }, timers().later)();
    expect(runs).toBe(1);
  });

  it('waits for the card to go, then runs once for everyone who asked', async () => {
    const hold = cardUpHold();
    const clock = timers();
    let runs = 0;
    const recount = whileNoCard(hold, async () => { runs++; return true; }, clock.later);
    const over = hold.raise();
    const asked = Promise.all([recount(), recount(), recount()]);
    expect(await settled(asked)).toBe(false);
    over();
    expect(clock.waiting.map((t) => t.ms)).toEqual([CLEAR_SETTLE_MS]);
    expect(runs).toBe(0);
    clock.pass();
    await asked;
    expect(runs).toBe(1);
  });

  it('stays waiting when the next deck is already open by then', async () => {
    const hold = cardUpHold();
    const clock = timers();
    let runs = 0;
    const recount = whileNoCard(hold, async () => { runs++; return true; }, clock.later);
    const first = hold.raise();
    const asked = recount();
    first();
    const second = hold.raise();
    clock.pass();
    expect([await settled(asked), runs]).toEqual([false, 0]);
    second();
    clock.pass();
    await asked;
    expect(runs).toBe(1);
  });

  it('starts over later when a card comes up partway, and is done only once a run went through', async () => {
    const hold = cardUpHold();
    const clock = timers();
    const ran: string[] = [];
    let go!: () => void;
    let part = new Promise<void>((r) => { go = r; });
    const recount = whileNoCard(hold, async (wanted) => {
      ran.push('start');
      await part;
      if (!wanted()) { ran.push('stopped'); return false; }
      ran.push('through');
      return true;
    }, clock.later);
    const asked = recount();
    const over = hold.raise();
    go();
    expect(await settled(asked)).toBe(false);
    expect(ran).toEqual(['start', 'stopped']);
    part = Promise.resolve();
    over();
    clock.pass();
    await asked;
    expect(ran).toEqual(['start', 'stopped', 'start', 'through']);
  });

  it('starts over at once when the card has already gone', async () => {
    const hold = cardUpHold();
    const said = [false, true];
    let runs = 0;
    await whileNoCard(hold, async () => said[runs++], timers().later)();
    expect(runs).toBe(2);
  });

  it('answers the ones waiting with a run somebody asks for in the meantime', async () => {
    const hold = cardUpHold();
    const clock = timers();
    let runs = 0;
    const recount = whileNoCard(hold, async () => { runs++; return true; }, clock.later);
    const over = hold.raise();
    const early = recount();
    over();
    // Someone asks before the wait is over: that run answers the waiting one too.
    await recount();
    await early;
    clock.pass();
    expect(runs).toBe(1);
  });

  it('passes on a failure to whoever asked', async () => {
    const hold = cardUpHold();
    const clock = timers();
    const recount = whileNoCard(hold, async () => { throw new Error('no'); }, clock.later);
    await expect(recount()).rejects.toThrow('no');
    const over = hold.raise();
    const asked = recount();
    over();
    clock.pass();
    await expect(asked).rejects.toThrow('no');
  });
});
