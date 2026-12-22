import { describe, expect, it } from 'vitest';
import { createSteer } from '../../src/reader/steer';

const gate = () => {
  let ok!: () => void;
  let fail!: (e: Error) => void;
  const promise = new Promise<void>((res, rej) => { ok = res; fail = rej; });
  return { save: () => promise, ok, fail };
};
const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createSteer', () => {
  it('says saving until the server answers, then saved', async () => {
    const row = createSteer('same');
    const a = gate();
    const done = row.choose('more', a.save);
    expect(row.get()).toMatchObject({ step: 'more', status: 'saving' });
    a.ok();
    await done;
    expect(row.get()).toMatchObject({ step: 'more', status: 'saved' });
  });

  it('goes back to the last choice the server took when a save fails', async () => {
    const row = createSteer('same');
    await row.choose('more', async () => {});
    const error = new Error('no');
    await row.choose('fewer', async () => { throw error; });
    expect(row.get()).toEqual({ step: 'more', status: null, failed: error });
  });

  it('does not go back to a choice that also failed', async () => {
    const row = createSteer('same');
    const a = gate();
    const b = gate();
    row.choose('more', a.save);
    const done = row.choose('fewer', b.save);
    await tick();
    a.fail(new Error('a'));
    b.fail(new Error('b'));
    await done;
    expect(row.get().step).toBe('same');
  });

  it('sends one save at a time, and only the last one reports', async () => {
    const row = createSteer('same');
    const a = gate();
    const sent: string[] = [];
    row.choose('more', () => { sent.push('more'); return a.save(); });
    const done = row.choose('fewer', async () => { sent.push('fewer'); });
    await tick();
    expect(sent).toEqual(['more']);
    expect(row.get().status).toBe('saving');
    a.ok();
    await done;
    expect(sent).toEqual(['more', 'fewer']);
    expect(row.get()).toMatchObject({ step: 'fewer', status: 'saved' });
  });
});
