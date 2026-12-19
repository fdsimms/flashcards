import { NativeTabs } from 'expo-router/native-tabs';
import React from 'react';
import { useApp } from '../../ui/AppContext';
import { ReaderMiniPlayer } from '../../ui/reader/ReaderMiniPlayer';
import { useVideoPill } from '../../ui/reader/useVideoPlace';
import { VideoMiniPlayer } from '../../ui/reader/VideoMiniPlayer';
import { useInboxDriver, useInboxItems } from '../../ui/inboxStore';
import { useAudioQueue } from '../../ui/useAudioQueue';
import { useHomeShortcuts } from '../../ui/useHomeShortcuts';
import { useShareInbox } from '../../ui/useShareInbox';

/**
 * The bottom tab bar: Today (the first screen: only what's for today), Decks (every deck), Read
 * (Read & Listen's shelf, once it's signed in or needs its passphrase again, as the deck list's row
 * used to), Listen (videos, podcasts and audio lessons, while it's signed in; the `(lessons)` group,
 * its name before it was Listen), and Practice (src/tools/). Everything else (Review, Settings, the reader...) is pushed on
 * the root stack, over the bar.
 */
export default function TabsLayout() {
  const { reader } = useApp();
  // Long-press Franki's icon: Add words (Quick add).
  useHomeShortcuts();
  // Text shared to Franki from another app opens Your own text or Quick add (useShareInbox).
  useShareInbox();
  // New FSRS weights and skill cards waiting for a look (src/core/inbox.ts): read after each sync, counted on the Decks tab.
  useInboxDriver();
  const waiting = useInboxItems().length;
  // Up Next has something playing or waiting to (useAudioQueue).
  const audio = useAudioQueue();
  // The last video watched, when Up Next isn't what was last played: a way back to Watch (VideoMiniPlayer).
  const video = useVideoPill(audio);
  const playing = video !== null || (audio.queue.now !== null && !audio.hidden);
  return (
    // On iOS 26 the bar shrinks as a list scrolls down and comes back on scrolling up; on iPad it can become a sidebar.
    <NativeTabs minimizeBehavior="onScrollDown" sidebarAdaptable>
      {/* While Up Next has something playing, or paused where it stopped: a pill above the tab bar, on every tab (iOS 26). */}
      {playing ? <NativeTabs.BottomAccessory>{video ? <VideoMiniPlayer place={video} /> : <ReaderMiniPlayer />}</NativeTabs.BottomAccessory> : null}
      <NativeTabs.Trigger name="(today)">
        <NativeTabs.Trigger.Label>Today</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'sun.max', selected: 'sun.max.fill' }} md="today" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(decks)">
        <NativeTabs.Trigger.Label>Decks</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'rectangle.stack', selected: 'rectangle.stack.fill' }} md="style" />
        {/* Not `hidden`: expo-router ignores it when the text is set, and "0" is text, so a zero showed as a badge. */}
        {waiting > 0 ? <NativeTabs.Trigger.Badge>{String(waiting)}</NativeTabs.Trigger.Badge> : null}
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(read)" hidden={!reader.api && !reader.notice}>
        <NativeTabs.Trigger.Label>Read</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'book', selected: 'book.fill' }} md="menu_book" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(lessons)" hidden={!reader.api}>
        <NativeTabs.Trigger.Label>Listen</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'headphones', selected: 'headphones' }} md="headphones" />
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="(practice)">
        <NativeTabs.Trigger.Label>Practice</NativeTabs.Trigger.Label>
        <NativeTabs.Trigger.Icon sf={{ default: 'dice', selected: 'dice.fill' }} md="casino" />
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
