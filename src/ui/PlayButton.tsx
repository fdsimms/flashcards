import React from 'react';
import { ActivityIndicator, View } from 'react-native';
import { languageKey, languageName } from '../core/voices';
import { haptic } from './haptics';
import { Icon, Tappable } from './kit';
import { PlayDot } from './PlayCircle';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from './quietPlay';
import { cardMargins } from './SwipeCard';
import { hairline, lift, MIN_TAP, radius, smooth, space, useTheme } from './theme';
import { useSoundingButton, type PlaySound } from './useSoundingButton';
import { useVoiceLink } from './useVoiceLink';

/**
 * A play button for text read aloud (useRecordedVoice, or the phone's voice): a play icon, and beside it, when the language
 * is known, a gear icon that opens that language's voice and speed (Settings, Voices), so a
 * voice that sounds wrong can be changed from the screen that played it. While its sound plays the
 * play icon is a pause icon, and tapping it stops the sound; while a recording is fetched it is a spinner. `speech` is the language
 * the text is read in (th-TH); without one it's the play icon alone.
 */
export function PlayPill({ label, onPlay, speech, raised }: { label: string; onPlay: PlaySound; speech?: string; raised?: boolean }) {
  const c = useTheme();
  const openVoice = useVoiceLink();
  const { playing, loading, tap } = useSoundingButton();
  const quiet = useQuietPlay();
  const half = { minHeight: MIN_TAP, minWidth: MIN_TAP + space.s, alignItems: 'center', justifyContent: 'center' } as const;
  // Raised: floating over a card, whose own fill is the pill's usual fill, so it's the accent color with a shadow to stand off it.
  // On the table the accent is the main button's ink, so there it's a quieter gold with an edge, and Show answer stays the one dark button.
  // Gray in Quiet mode: it opens the choices rather than playing.
  const [fill, icon] = quiet ? [raised && c.cards ? c.raised : c.fill, c.textSecondary] : !raised ? [c.fill, c.accent] : c.cards ? [c.raised, c.text] : [c.accent, c.onAccent];
  const pill = (
    <View style={{ flexDirection: 'row', alignItems: 'stretch', borderRadius: radius.pill, backgroundColor: fill, overflow: 'hidden', ...smooth, ...(raised && c.cards ? { borderWidth: 1, borderColor: c.raisedEdge } : null) }}>
      <Tappable onPress={quiet ?? (() => tap(onPlay))} accessibilityRole="button" accessibilityLabel={quiet ? QUIET_PLAY_LABEL : playing ? 'Pause' : label} accessibilityState={{ busy: loading }} scaleTo={0.94} style={half}>
        {loading && !quiet ? <ActivityIndicator size="small" color={icon} /> : <Icon name={quiet ? QUIET_ICON : playing ? 'pause.fill' : 'play.fill'} size={18} color={icon} />}
      </Tappable>
      {speech ? (
        <>
          <View style={raised ? { width: hairline, backgroundColor: icon, opacity: 0.35 } : { width: hairline, backgroundColor: c.border }} />
          <Tappable
            onPress={() => { haptic.tap(); openVoice(speech); }}
            accessibilityRole="button"
            accessibilityLabel={`${languageName(languageKey(speech))} voice and speed`}
            scaleTo={0.94}
            style={half}
          >
            <Icon name="gearshape" size={18} color={icon} />
          </Tappable>
        </>
      ) : null}
    </View>
  );
  // The shadow goes on a wrapper: the pill clips its contents, which would clip its own shadow.
  return raised ? <View style={{ borderRadius: radius.pill, ...lift(c, 'high') }}>{pill}</View> : pill;
}

/** The round button beside a word or a line (`PlayDot`), for a sound of its own: a pause icon while it plays, a spinner while its recording is fetched. */
export function SoundDot({ label, onPlay, speaker }: { label: string; onPlay: PlaySound; speaker?: boolean }) {
  const { playing, loading, tap } = useSoundingButton();
  return <PlayDot label={label} speaker={speaker} playing={playing} loading={loading} onPress={() => tap(onPlay)} />;
}

/** Room the card's scrolling content leaves under its last line, so the floating Play button never covers it. */
export const PLAY_BUTTON_CLEARANCE = MIN_TAP + space.l + space.m;

/** Ends a card's scroll bar above the floating Play button, so the bar doesn't run behind it. */
export function playButtonScrollInsets(hasButton: boolean) {
  return { bottom: hasButton ? PLAY_BUTTON_CLEARANCE : 0 };
}

/**
 * Review's Play button, fixed in the card's bottom right corner so it's under the thumb whatever the card's length.
 * `lift` raises it clear of a band along the card's foot (the aspect question).
 */
export function PlayButton({ onPlay, speech, lift = 0, label = 'Play the word' }: { onPlay: PlaySound; speech?: string; lift?: number; label?: string }) {
  const c = useTheme();
  // Inside the card's corner on the table, where its edge is a line the button would sit on.
  const at = c.cards ? { right: cardMargins(c).side + space.m, bottom: cardMargins(c).bottom + space.m } : { right: space.l, bottom: space.l };
  return (
    <View style={{ position: 'absolute', right: at.right, bottom: at.bottom + lift }}>
      <PlayPill label={label} onPlay={onPlay} speech={speech} raised />
    </View>
  );
}
