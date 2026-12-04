import { usePathname, useRouter } from 'expo-router';
import React, { useEffect, useSyncExternalStore } from 'react';
import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LANGUAGES } from '../reader/languages';
import { vocabWatch, watchStateOf } from '../reader/vocabWatch';
import { useApp } from './AppContext';
import { Banner } from './kit';
import { Reveal } from './motion';
import { TODAY_PATH } from './tabPaths';
import { space, useTheme } from './theme';

const POLL_MS = 3000;
const CHECK_PATH = '/read-vocab-check';


/**
 * What the banner says, or null when there's nothing to announce. No effects, so Today can
 * call it too; the waiting and the clean-up live in `VocabReadyBanner`, which is mounted once.
 */
export function useVocabReady() {
  const router = useRouter();
  const { reader } = useApp();
  const language = reader.settings?.language;
  // No `usePathname` here: Today calls this, and the pathname would re-render Today (and rebuild its
  // header) on every push anywhere in the app. Nothing is waited on while the check is open: its
  // screen clears the watch as it opens and starts it only as it's left (ReadVocabCheck).
  const watch = useSyncExternalStore(vocabWatch.subscribe, vocabWatch.get);
  // The check opens on the language being read, so a banner for another one would open the wrong
  // questions: drop it. Reaching the check again from that language's settings shows its state.
  const stale = !!watch && watch.state !== 'waiting' && watch.language !== language;
  if (!watch || watch.state === 'waiting' || stale) return { watch, stale, banner: null };
  const name = LANGUAGES[watch.language].name;
  const ready = watch.state === 'ready';
  return {
    watch,
    stale,
    banner: {
      ready,
      message: ready ? `The ${name} vocabulary check is ready` : `Couldn't write the ${name} questions`,
      hint: ready ? 'Tap to start' : 'Tap to see why and try again',
      open: () => { vocabWatch.clear(); router.push(CHECK_PATH); },
      dismiss: () => vocabWatch.clear(),
    },
  };
}

/** The banner's card: the same on Today and floating over any other screen. */
export function VocabReadyCard({ banner }: { banner: NonNullable<ReturnType<typeof useVocabReady>['banner']> }) {
  const c = useTheme();
  const { ready, message, hint } = banner;
  return (
    <Reveal>
      <Banner icon={ready ? 'checkmark.circle.fill' : 'exclamationmark.triangle.fill'} iconColor={ready ? c.good : c.warning} title={message} hint={hint} onPress={banner.open} onDismiss={banner.dismiss} />
    </Reveal>
  );
}

/**
 * Says the vocabulary check's questions are ready when its screen was left while the server was
 * still writing them. It keeps asking in the background while Franki is open (the server pushes
 * nothing, so it can't reach you outside the app), and a tap opens the check.
 */
export function VocabReadyBanner() {
  const pathname = usePathname();
  const insets = useSafeAreaInsets();
  const { reader } = useApp();
  const api = reader.api;
  const { watch, stale, banner } = useVocabReady();

  // The check is open again: it shows its own state, so there's nothing to wait for or announce.
  useEffect(() => { if (pathname === CHECK_PATH) vocabWatch.clear(); }, [pathname]);
  // Without Read & Listen (signed out, or sync off) there's nobody to ask.
  useEffect(() => { if (!api) vocabWatch.clear(); }, [api]);

  const waitingOn = watch?.state === 'waiting' ? watch.language : null;
  useEffect(() => {
    if (!api || !waitingOn) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const look = async () => {
      try {
        const bank = await api.vocabCheck(waitingOn);
        if (cancelled) return;
        const next = watchStateOf(bank.state);
        if (next === 'waiting') timer = setTimeout(look, POLL_MS);
        else vocabWatch.finish(waitingOn, next);
      } catch {
        // A dropped connection shouldn't end the wait: ask again.
        if (!cancelled) timer = setTimeout(look, POLL_MS);
      }
    };
    look();
    return () => { cancelled = true; if (timer) clearTimeout(timer); };
  }, [api, waitingOn]);

  useEffect(() => { if (stale) vocabWatch.clear(); }, [stale]);

  // Today shows it in its own stack, beside the sync problem, so it never covers either.
  // On Today the banner sits in the screen's own stack instead of floating.
  if (!banner || pathname === TODAY_PATH || pathname === CHECK_PATH) return null;
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + space.s, left: space.l, right: space.l }}>
      <VocabReadyCard banner={banner} />
    </View>
  );
}
