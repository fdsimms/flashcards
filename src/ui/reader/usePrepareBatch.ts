import { useCallback, useEffect, useRef, useState } from 'react';
import { failureText } from '../../core/failure';
import type { Checked } from '../../reader/library';

/** One item of a batch: how to check what adding it gives, and how to add it once that's been approved. */
export type BatchJob = {
  key: string;
  title: string;
  /** What adding it would give (a preview), fetched without paying for anything. */
  check: () => Promise<Omit<Checked, 'key' | 'title'>>;
  /** Adds it, as the one-at-a-time screens do. Safe to run again: the server doesn't make a text twice. */
  add: () => Promise<void>;
};

type Phase = 'idle' | 'checking' | 'review' | 'adding';

/**
 * A batch of episodes or videos taken one after another: check each (so the price is known before
 * anything is paid for), show the total, then add the ones that checked out. An item that can't be
 * checked or added is left out with the reason, never stops the rest. Leaving the screen or
 * cancelling drops the batch (`generation`), so a check that returns late is thrown away.
 */
export function usePrepareBatch() {
  const [phase, setPhase] = useState<Phase>('idle');
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const [checked, setChecked] = useState<Checked[]>([]);
  const [skipped, setSkipped] = useState<{ title: string; why: string }[]>([]);
  const jobs = useRef<BatchJob[]>([]);
  const generation = useRef(0);
  useEffect(() => () => { generation.current++; }, []);

  const check = useCallback(async (list: BatchJob[]) => {
    const mine = ++generation.current;
    jobs.current = list;
    setPhase('checking');
    setProgress({ done: 0, total: list.length });
    setChecked([]);
    setSkipped([]);
    const ok: Checked[] = [];
    const out: { title: string; why: string }[] = [];
    for (const [i, job] of list.entries()) {
      try {
        ok.push({ key: job.key, title: job.title, ...(await job.check()) });
      } catch (e) {
        out.push({ title: job.title, why: failureText(e, { next: 'Try again.' }) });
      }
      if (generation.current !== mine) return;
      setProgress({ done: i + 1, total: list.length });
    }
    setChecked(ok);
    setSkipped(out);
    setPhase(ok.length ? 'review' : 'idle');
  }, []);

  /** Adds what was checked; resolves with how many went through. */
  const prepare = useCallback(async (): Promise<number> => {
    const mine = ++generation.current;
    const wanted = jobs.current.filter((j) => checked.some((c) => c.key === j.key));
    setPhase('adding');
    setProgress({ done: 0, total: wanted.length });
    const out: { title: string; why: string }[] = [];
    let added = 0;
    for (const [i, job] of wanted.entries()) {
      try {
        await job.add();
        added++;
      } catch (e) {
        out.push({ title: job.title, why: failureText(e, { next: 'Try again.' }) });
      }
      if (generation.current !== mine) return added;
      setProgress({ done: i + 1, total: wanted.length });
    }
    setSkipped(out);
    setChecked([]);
    setPhase('idle');
    return added;
  }, [checked]);

  const cancel = useCallback(() => {
    generation.current++;
    setPhase('idle');
    setChecked([]);
    setSkipped([]);
  }, []);

  return { phase, progress, checked, skipped, check, prepare, cancel };
}
