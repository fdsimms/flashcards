import type { SFSymbol } from 'expo-symbols';
import { showActionSheet } from './actionSheet';
import { keyOf, titleOf, type QueueItem } from '../reader/audioQueue';
import { isGlossOnly } from '../reader/languages';
import { haptic } from './haptics';
import { useAudioQueue } from './useAudioQueue';

/** Something else a list's long-press offers beside Up Next's (the shelf's Remove). */
/** `icon` shows in the native menus (HoldMenu), not in the action sheet. */
export type MenuExtra = { label: string; icon?: SFSymbol; destructive?: boolean; onPress: () => void };

/**
 * What a text, a lesson or an episode offers on a touch and hold: Play Now, Play Next, Play Later
 * (Up Next, useAudioQueue.ts), and whatever else that list offers. Play Next and Play Later on the
 * one playing aren't offered. The action sheet (useQueueMenu) and Listen's context menus both list
 * these.
 */
export function useQueueActions() {
  const queue = useAudioQueue();
  return (item: QueueItem, extras: MenuExtra[] = []): MenuExtra[] => {
    const playing = queue.queue.now !== null && keyOf(queue.queue.now) === keyOf(item);
    // A text in a language with no voices (Toki Pona) has nothing to play, so only the list's own actions are offered.
    const silent = item.kind === 'text' && isGlossOnly(item.language);
    return [
      ...(silent ? [] : [{ label: playing ? 'Play' : 'Play Now', icon: 'play.fill' as const, onPress: () => queue.playNow(item) }]),
      ...(playing || silent ? [] : [
        { label: 'Play Next', icon: 'text.line.first.and.arrowtriangle.forward' as const, onPress: () => queue.playNext(item) },
        { label: 'Play Later', icon: 'text.line.last.and.arrowtriangle.forward' as const, onPress: () => queue.playLater(item) },
      ]),
      ...extras,
    ];
  };
}

/**
 * A text's or a lesson's long-press: `useQueueActions` in the system's action sheet, as the shelf's
 * Remove already was. `message` is a line under the title, for an action of the list's that needs
 * explaining.
 */
export function useQueueMenu() {
  const queueActions = useQueueActions();
  return (item: QueueItem, extras: MenuExtra[] = [], message?: string) => {
    const actions = queueActions(item, extras);
    if (actions.length === 0) return;
    const destructive = actions.findIndex((a) => a.destructive);
    haptic.select();
    showActionSheet(
      {
        title: titleOf(item),
        ...(message ? { message } : {}),
        options: [...actions.map((a) => a.label), 'Cancel'],
        cancelButtonIndex: actions.length,
        ...(destructive >= 0 ? { destructiveButtonIndex: destructive } : {}),
      },
      (i) => {
        const action = actions[i];
        if (!action) return;
        haptic.tap();
        action.onPress();
      },
    );
  };
}
