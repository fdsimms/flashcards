import { Stack } from 'expo-router';
import React from 'react';
import { repeatLabel, type RepeatMode } from '../../reader/audioQueue';

/**
 * Watch's header menu. An episode's has what its player leaves out to give the lines room (EpisodePane): its show's
 * page, the sleep timer, repeat and Up Next. A plain function, since `Stack.Toolbar` drops a component of our own.
 */
export function watchToolbar({ episode, onTranslateAgain, onTranscribeAgain }: {
  episode: {
    show: string;
    onShow: () => void;
    /** The sleep timer's name, with what's left while it's set. */
    sleepLabel: string;
    sleeping: boolean;
    onSleep: () => void;
    repeat: RepeatMode;
    onRepeat: () => void;
    onUpNext: () => void;
  } | null;
  onTranslateAgain: () => void;
  /** Undefined where it isn't offered (useTranscribeAgain). */
  onTranscribeAgain: (() => void) | undefined;
}) {
  return (
    <Stack.Toolbar placement="right">
      <Stack.Toolbar.Menu icon="ellipsis.circle" accessibilityLabel="More">
        {episode ? <Stack.Toolbar.MenuAction icon="square.stack" subtitle={episode.show} onPress={episode.onShow}>All episodes</Stack.Toolbar.MenuAction> : null}
        {episode ? <Stack.Toolbar.MenuAction icon="moon.zzz" isOn={episode.sleeping} onPress={episode.onSleep}>{episode.sleepLabel}</Stack.Toolbar.MenuAction> : null}
        {episode ? <Stack.Toolbar.MenuAction icon={episode.repeat === 'one' ? 'repeat.1' : 'repeat'} isOn={episode.repeat !== 'off'} onPress={episode.onRepeat}>{repeatLabel(episode.repeat)}</Stack.Toolbar.MenuAction> : null}
        {episode ? <Stack.Toolbar.MenuAction icon="list.bullet" onPress={episode.onUpNext}>Up Next</Stack.Toolbar.MenuAction> : null}
        <Stack.Toolbar.MenuAction icon="arrow.triangle.2.circlepath" onPress={onTranslateAgain}>Translate again</Stack.Toolbar.MenuAction>
        {onTranscribeAgain ? <Stack.Toolbar.MenuAction icon="waveform" subtitle="Lights each word when it's said" onPress={onTranscribeAgain}>Transcribe again</Stack.Toolbar.MenuAction> : null}
      </Stack.Toolbar.Menu>
    </Stack.Toolbar>
  );
}
