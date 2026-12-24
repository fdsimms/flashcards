import { useFocusEffect } from 'expo-router';
import React, { useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useApp } from './AppContext';
import { haptic } from './haptics';
import { Icon, Tappable } from './kit';
import { MIN_TAP, radius, space, useTheme } from './theme';

/**
 * Romanization on a skill card and in the Practice tools waits for a tap, as an Omnilanguage card's does,
 * unless Settings, Show romanization and translation is on. One button shows every romanized line on
 * screen at once, and they close again at the next question. Outside a provider the lines just show.
 */
interface State {
  shown: boolean;
  /** Undefined where nothing is hidden, so there's no button. */
  toggle?: () => void;
  /** Names the question on screen, where the provider isn't told it (`useRomanFace`). */
  setFace: (face: string) => void;
}
const Romanization = React.createContext<State>({ shown: true, setFace: () => {} });

export const useRomanShown = (): boolean => useContext(Romanization).shown;

/** A romanized line, for a screen that builds it outside the provider it's drawn in. */
export function RomanOnly({ children }: { children: React.ReactNode }) {
  return useRomanShown() ? <>{children}</> : null;
}

export function useRomanFace(face: string) {
  const { setFace } = useContext(Romanization);
  useEffect(() => { setFace(face); }, [face, setFace]);
}

export function RomanizationProvider({ always, face, children }: { always: boolean; /** The question on screen: what was opened closes again when it changes. */ face?: string; children: React.ReactNode }) {
  const [told, setFace] = useState('');
  const [openFace, setOpenFace] = useState<string | null>(null);
  const on = face ?? told;
  const open = openFace === on;
  const value = useMemo(() => ({ shown: always || open, toggle: always ? undefined : () => setOpenFace(open ? null : on), setFace }), [always, open, on]);
  return <Romanization.Provider value={value}>{children}</Romanization.Provider>;
}

/** The provider for a screen that doesn't already hold the setting, read again each time the screen comes back. */
export function SettingRomanization({ children }: { children: React.ReactNode }) {
  const { repo } = useApp();
  const [always, setAlways] = useState(false);
  useFocusEffect(useCallback(() => { repo.showCardHints().then(setAlways, () => {}); }, [repo]));
  return <RomanizationProvider always={always}>{children}</RomanizationProvider>;
}

/**
 * A play button and the romanization button, side by side under an answer (never stacked, which read as
 * two unrelated circles). Either may be absent: the other stays centered.
 */
export function AnswerButtons({ play, romanized }: { play: React.ReactNode; /** There's a romanized line to show. */ romanized: boolean }) {
  return (
    <View style={{ flexDirection: 'row', justifyContent: 'center', gap: space.l }}>
      {play}
      {romanized ? <RomanizationButton paired /> : null}
    </View>
  );
}

export function RomanizationButton({ paired = false }: { /** Beside a play button: it takes that button's fill, and an edge marks it as on. */ paired?: boolean }) {
  const c = useTheme();
  const { shown, toggle } = useContext(Romanization);
  if (!toggle) return null;
  return (
    <Tappable
      accessibilityRole="button"
      accessibilityState={{ selected: shown }}
      accessibilityLabel="Romanization"
      onPress={() => { haptic.select(); toggle(); }}
      style={{ alignSelf: 'center', width: MIN_TAP, height: MIN_TAP, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center', backgroundColor: paired || shown ? c.accentFill : c.fill, ...(paired ? { borderWidth: 2, borderColor: shown ? c.accentInk : 'transparent' } : null) }}
    >
      <Icon name="textformat" size={20} color={c.accentInk} />
    </Tappable>
  );
}
