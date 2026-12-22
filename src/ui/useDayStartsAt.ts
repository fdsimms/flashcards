import { useEffect, useState } from 'react';
import { DAY_STARTS_AT_HOUR } from '../core/config';
import type { Repo } from '../db/repo';

/** The hour the study day starts at (the collection's "Next day starts at"), the usual one until it's read. */
export function useDayStartsAt(repo: Repo | null | undefined): number {
  const [hour, setHour] = useState(DAY_STARTS_AT_HOUR);
  useEffect(() => {
    let live = true;
    repo?.collectionSettings().then((s) => { if (live) setHour(s.dayStartsAtHour); }).catch(() => undefined);
    return () => { live = false; };
  }, [repo]);
  return hour;
}
