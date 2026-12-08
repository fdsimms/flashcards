import React from 'react';
import { Alert } from 'react-native';
import { ApiError, type AutoSourceKind, type GlossLanguage } from '../../reader/api';
import { isAutoPrepared } from '../../reader/autoPrepare';
import { failureText } from '../../core/failure';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { SwitchRow } from '../kit';
import { autoPrepare, useAutoPrepare } from './autoPrepareStore';

/**
 * A followed show's, channel's or playlist's Prepare new episodes (or videos) for reading along
 * (docs/read-and-listen/architecture.md, "Preparing automatically"): on, what comes out after is
 * translated and glossed without a tap, until the month's limit (Downloads) is reached. A row for a
 * `Group`. `there`: a channel's or playlist's videos listed now, which it leaves; a show's episodes
 * are read from its feed by the server.
 */
export function AutoPrepareRow({ kind, source, language, there, first }: { kind: AutoSourceKind; source: string; language: GlossLanguage; there?: readonly string[]; first?: boolean }) {
  const api = useApp().reader.serverApi;
  const state = useAutoPrepare(api);
  const on = isAutoPrepared(state, kind, source);
  const episodes = kind === 'podcast';
  const toggle = (next: boolean) => {
    if (!api) return;
    autoPrepare.set(api, kind, source, language, next, there).then(() => haptic.tap(), (e: unknown) => {
      Alert.alert(next ? "Couldn't turn on preparing" : "Couldn't turn off preparing", e instanceof ApiError ? e.message : failureText(e, { next: 'Try again.' }));
    });
  };
  return (
    <SwitchRow
      first={first}
      label={episodes ? 'Prepare new episodes for reading along' : 'Prepare new videos for reading along'}
      hint={episodes
        ? "Translates and glosses each one when it comes out. Stops when this month's limit is reached."
        : "Reads the subtitles and translates each new video the next time you open Franki. Stops when this month's limit is reached."}
      value={on}
      onValueChange={toggle}
    />
  );
}
