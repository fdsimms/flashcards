import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { studyDayKey } from '../core/day';
import { failureText } from '../core/failure';
import type { Repo } from '../db/repo';
import type { TableState } from '../tools/tableHolds';

/** Which conjugation tables are practiced and whether today's new one is used, read again each time the screen comes back. */
export function useTableState(repo: Repo): { tables: TableState | undefined; putOff: (now: Date, dayStartsAtHour: number) => void } {
  const [tables, setTables] = useState<TableState>();
  useFocusEffect(useCallback(() => {
    let live = true;
    // Unread, nothing waits: a card must never be stuck behind a setting that can't be read.
    Promise.all([repo.formTablesDone(), repo.formTableDay()])
      // The same object while nothing changed, so the queue isn't built again for it.
      .then(([done, day]) => { if (live) setTables((prev) => (prev && prev.day === day && prev.done.join() === done.join() ? prev : { done, day })); })
      .catch(() => undefined);
    return () => { live = false; };
  }, [repo]));
  const putOff = useCallback((now: Date, dayStartsAtHour: number) => {
    const day = studyDayKey(now, dayStartsAtHour);
    repo.saveFormTableDay(day)
      .then(() => setTables((prev) => prev && { ...prev, day }))
      .catch((e) => Alert.alert("Couldn't put this off", failureText(e, { next: 'Try again.' })));
  }, [repo]);
  return { tables, putOff };
}
