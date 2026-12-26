import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert } from 'react-native';
import { studyDayKey } from '../core/day';
import { failureText } from '../core/failure';
import type { Repo } from '../db/repo';
import type { LessonKind } from '../tools/lessonKeys';
import type { TableState } from '../tools/tableHolds';
import { isOwnKey } from '../tools/verbTeaching';

/**
 * Which groups of verbs, nouns and adjectives are practiced and whether today's new one of each kind is used, read again each time the screen comes back.
 * `shown` is the verbs on their own whose table has been seen, kept apart because they hold no card: one more mustn't build the queue again.
 */
export function useTableState(repo: Repo): { /** Undefined while being read, null when it couldn't be. */ tables: TableState | null | undefined; shown: readonly string[]; putOff: (kind: LessonKind, now: Date, dayStartsAtHour: number) => void; markShown: (keys: readonly string[]) => void } {
  const [tables, setTables] = useState<TableState | null>();
  const [shown, setShown] = useState<readonly string[]>([]);
  useFocusEffect(useCallback(() => {
    let live = true;
    // Unread, nothing waits: a card must never be stuck behind a setting that can't be read.
    Promise.all([repo.formTablesDone(), repo.formTableDays()])
      .then(([all, days]) => {
        if (!live) return;
        const done = all.filter((key) => !isOwnKey(key));
        const own = all.filter(isOwnKey);
        // The same object while nothing changed, so the queue isn't built again for it.
        setTables((prev) => (prev && prev.days.verb === days.verb && prev.days.noun === days.noun && prev.done.join() === done.join() ? prev : { done, days }));
        setShown((prev) => (prev.join() === own.join() ? prev : own));
      })
      .catch(() => { if (live) setTables((prev) => prev ?? null); });
    return () => { live = false; };
  }, [repo]));
  const putOff = useCallback((kind: LessonKind, now: Date, dayStartsAtHour: number) => {
    const day = studyDayKey(now, dayStartsAtHour);
    repo.saveFormTableDay(kind, day)
      .then(() => setTables((prev) => prev && { ...prev, days: { ...prev.days, [kind]: day } }))
      .catch((e) => Alert.alert("Couldn't put this off", failureText(e, { next: 'Try again.' })));
  }, [repo]);
  const markShown = useCallback((keys: readonly string[]) => {
    setShown((prev) => [...prev, ...keys.filter((key) => !prev.includes(key))]);
    // One that couldn't be saved is only shown once more.
    void (async () => { for (const key of keys) await repo.saveFormTableDone(key); })().catch(() => undefined);
  }, [repo]);
  return { tables, shown, putOff, markShown };
}
