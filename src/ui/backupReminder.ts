import * as Notifications from 'expo-notifications';
import { useRouter } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef, useState } from 'react';
import type { DeckRow } from '../core/deckTree';
import { backupReminderPlan } from '../db/backup';
import type { AppRepo } from './AppContext';
import { landInstantly } from '../core/linkLanding';
import { launchSplash } from './launchSplash';

/**
 * The backup reminder's phone side (src/db/backup.ts, `backupReminderPlan`, has the rules): the
 * on/off setting, kept in the Keychain like the study reminder's, and the notifications handed to
 * iOS. Off until turned on (Backup). Nothing leaves the phone.
 */

const KEY = 'backupReminder.on';
/** Every backup reminder starts with this, so a rewrite removes only its own and never the study reminder's. */
const ID_PREFIX = 'backup-reminder-';
const ROUTE = '/backup';

let current: boolean | undefined;
const listeners = new Set<(on: boolean) => void>();

async function load(): Promise<boolean> {
  current ??= (await SecureStore.getItemAsync(KEY).catch(() => null)) === 'true';
  return current;
}

/** Saves the setting, throwing when the Keychain won't take it. */
export async function saveBackupReminder(on: boolean): Promise<void> {
  await SecureStore.setItemAsync(KEY, String(on));
  current = on;
  for (const l of listeners) l(on);
}

/** Whether the reminder is on, following every save; undefined until it's been read. */
export function useBackupReminderOn(): boolean | undefined {
  const [on, setOn] = useState<boolean | undefined>(current);
  useEffect(() => {
    let live = true;
    load().then((v) => { if (live) setOn(v); });
    listeners.add(setOn);
    return () => { live = false; listeners.delete(setOn); };
  }, []);
  return on;
}

// One rewrite at a time, in the order asked, and the last backup is read inside it: two recounts
// close together mustn't interleave their cancels and adds, or write from a time that's gone stale.
let queue: Promise<void> = Promise.resolve();

function reschedule(repo: AppRepo, on: boolean, firstAddedAt: number | null, dayStartsAtHour: number): Promise<void> {
  queue = queue.then(async () => {
    const pending = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(pending
      .filter((n) => n.identifier.startsWith(ID_PREFIX))
      .map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
    if (!on) return;
    const plan = backupReminderPlan({ lastBackupAt: await repo.lastBackupAt(), firstAddedAt, now: new Date(), dayStartsAtHour });
    for (const [i, r] of plan.entries()) {
      await Notifications.scheduleNotificationAsync({
        identifier: `${ID_PREFIX}${i}`,
        content: { title: r.title, body: r.body, sound: 'default', data: { route: ROUTE } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at },
      });
    }
  }).catch(() => {
    // A reminder that couldn't be written is tried again at the next recount.
  });
  return queue;
}

/**
 * Keeps the scheduled backup reminders in step with the setting and the last backup, rewritten
 * each time the deck list is recounted (the Backup screen asks for one after a backup), and opens
 * Backup when a reminder is tapped, including the tap that launched the app.
 */
export function useBackupReminder(repo: AppRepo | undefined, decks: DeckRow[], firstAddedAt: number | null | undefined, dayStartsAtHour: number): void {
  const on = useBackupReminderOn();
  const router = useRouter();
  // `decks` is only the sign of a recount; `firstAddedAt` comes from the same recount (useDeckRows),
  // since reading every note again here doubled the work of each one.
  useEffect(() => {
    if (!repo || on === undefined || firstAddedAt === undefined) return;
    reschedule(repo, on, firstAddedAt, dayStartsAtHour);
  }, [repo, on, decks, firstAddedAt, dayStartsAtHour]);

  const tap = Notifications.useLastNotificationResponse();
  const opened = useRef<string>(undefined);
  useEffect(() => {
    // `undefined` while expo-notifications is still finding out. A tap that isn't a backup reminder's
    // has nothing for this to open, so the launch splash needn't wait on it (launchSplash.ts).
    if (tap === undefined) return;
    if (!tap || tap.notification.request.content.data?.route !== ROUTE) {
      launchSplash.done('notification');
      return;
    }
    if (!repo) return;
    // The same response is still "last" on every later render: open Backup once for it.
    const id = `${tap.notification.request.identifier}@${tap.notification.date}`;
    if (opened.current === id) return;
    opened.current = id;
    // Without sliding, like a link from outside, so the screen it was left on isn't seen first. On a
    // launch the splash stays up until Backup is on screen.
    void landInstantly(() => router.push(ROUTE)).finally(() => launchSplash.done('notification'));
  }, [repo, tap]); // eslint-disable-line react-hooks/exhaustive-deps
}
