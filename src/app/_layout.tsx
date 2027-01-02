import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { useColorScheme } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { isRepeatPush } from '../core/repeatPush';
import { AppFontScope } from '../ui/AppFont';
import { AppProvider, useApp } from '../ui/AppContext';
import { HeldWork } from '../ui/HeldWork';
import { ConversationCopies } from '../ui/tools/ConversationCopies';
import '../ui/launchSplash';
import { ShelfDownloads } from '../ui/reader/ShelfDownloads';
import { EpisodeAutoDownloads } from '../ui/reader/EpisodeAutoDownloads';
import { ReaderPlayerProvider } from '../ui/useReaderPlayer';
import { AudioQueueProvider } from '../ui/useAudioQueue';
import { useStackScreenOptions } from '../ui/stackOptions';
import { useTheme } from '../ui/theme';
import { VocabReadyBanner } from '../ui/VocabReadyBanner';
import { WebViewWarmup } from '../ui/WebViewWarmup';

/**
 * The root of the app: the shared state, the navigation theme (the app's own palette, so a screen
 * never flashes the system's white or black while it slides in), and the stack every screen is
 * pushed onto (the tabs sit at its root). Each route file wraps one screen from src/ui; the screen
 * sets its own title and header buttons (`Screen` in src/ui/kit.tsx).
 */
/** The app's font (Settings, Font) for everything under the shared state. */
function FontScope({ children }: { children: React.ReactNode }) {
  return <AppFontScope repo={useApp().repo}>{children}</AppFontScope>;
}

/**
 * The root stack's router, with one change: a push that would put a screen on top of an identical
 * copy of itself does nothing (`isRepeatPush`), so a double tap on a button opens its screen once.
 * Every pushed screen is on this stack (each tab's own stack holds only the tab), so this covers all of them.
 */
const noRepeatPush: NonNullable<React.ComponentProps<typeof Stack>['UNSTABLE_router']> = (original) => ({
  // Handled, with the state as it was: the screen already on top stays focused.
  getStateForAction: (state, action, options) => (isRepeatPush(state, action)
    ? { state, affectedRouteKey: state.routes[state.index]?.key }
    : original.getStateForAction(state, action, options)),
});

/** The root stack. Its own component so its header options are read inside `AppFontScope` and follow the app's font. */
function RootStack() {
  return (
    <Stack screenOptions={useStackScreenOptions()} UNSTABLE_router={noRepeatPush}>
      {/* The tabs (Decks, Read & Listen) each hold their own stack, with their own header. The
          title is never shown; it is the back button's label on a screen pushed over a tab,
          which would otherwise read "(tabs)", the route group's name. */}
      <Stack.Screen name="(tabs)" options={{ headerShown: false, title: 'Back' }} />
      {/* The note editor opens over Review and Browse as a sheet: half height first, pulled up to full. */}
      <Stack.Screen name="note-editor" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.65, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      <Stack.Screen name="quick-add" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="look-up" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="journal-entry" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      {/* Read & Listen's + button opens a new series, dialogue or story as a sheet, full height for the keyboard. */}
      <Stack.Screen name="read-write" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      {/* Audio lessons' words to teach: chosen from the decks, or typed in, as sheets (full height for the keyboard). */}
      <Stack.Screen name="lesson-words" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="lesson-add" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="lesson-word-add" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="lesson-why" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      {/* A cram's sheet (Practice, Cram): its name, its day and its first words, full height for the keyboard. */}
      <Stack.Screen name="cram-edit" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="deck-new" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="find-replace" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="fsrs-result" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.85, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      <Stack.Screen name="inbox" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      {/* The header's Offline button opens what's waiting for the connection as a short sheet. */}
      <Stack.Screen name="offline" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.5, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      {/* Swap on an item of Today's plan: what else could take its place, and Skip for today. */}
      <Stack.Screen name="plan-swap" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.85, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      <Stack.Screen name="watch-list" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.65, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      {/* Show forms, after a form card's miss: the word's cases or the tense's persons. */}
      <Stack.Screen name="word-forms" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      <Stack.Screen name="word-table" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.75, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      <Stack.Screen name="ipa" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.6, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      {/* A Norwegian card's tone chip opens what the two word tones are, with pairs to hear. */}
      <Stack.Screen name="norwegian-tones" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.85, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      {/* The tab bar's player opens Now Playing as a sheet, and its Up Next button the queue over it. */}
      <Stack.Screen name="now-playing" options={{ presentation: 'formSheet', sheetAllowedDetents: [1], sheetGrabberVisible: true }} />
      <Stack.Screen name="up-next" options={{ presentation: 'formSheet', sheetAllowedDetents: [0.65, 1], sheetInitialDetentIndex: 0, sheetGrabberVisible: true }} />
      {/* The pull-down search: a card over the tab it was pulled from, which stays in sight behind it. */}
      <Stack.Screen name="spotlight" options={{ presentation: 'transparentModal', animation: 'fade', headerShown: false, contentStyle: { backgroundColor: 'transparent' } }} />
    </Stack>
  );
}

export default function RootLayout() {
  const c = useTheme();
  const dark = useColorScheme() === 'dark';
  const base = dark ? DarkTheme : DefaultTheme;
  const theme = {
    ...base,
    colors: { ...base.colors, primary: c.accent, background: c.bg, card: c.bg, text: c.text, border: c.border },
  };
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <ThemeProvider value={theme}>
      <AppProvider>
        <FontScope>
        <ReaderPlayerProvider>
        <AudioQueueProvider>
        <RootStack />
        <VocabReadyBanner />
        <HeldWork />
        <ConversationCopies />
        <ShelfDownloads />
        <EpisodeAutoDownloads />
        <WebViewWarmup />
        </AudioQueueProvider>
        </ReaderPlayerProvider>
        </FontScope>
      </AppProvider>
      <StatusBar style="auto" />
    </ThemeProvider>
    </GestureHandlerRootView>
  );
}
