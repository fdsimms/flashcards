import { Alert } from 'react-native';
import { ApiError, type AutoSourceKind, type GlossLanguage } from '../../reader/api';
import { isAutoPrepared } from '../../reader/autoPrepare';
import { failureText } from '../../core/failure';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { autoPrepare, useAutoPrepare } from './autoPrepareStore';

/**
 * A followed show's, channel's or playlist's Prepare new episodes (or videos) automatically
 * (docs/read-and-listen/architecture.md, "Preparing automatically"), for the page's header menu: on, what
 * comes out after is translated and glossed without a tap, until the month's limit (Downloads) is reached.
 * `there`: a channel's or playlist's videos listed now, which it leaves; a show's episodes are read from
 * its feed by the server. Says so when the server refuses.
 */
export function useAutoPrepareSwitch(kind: AutoSourceKind, source: string, language: GlossLanguage, there?: readonly string[]) {
  const api = useApp().reader.serverApi;
  const on = isAutoPrepared(useAutoPrepare(api), kind, source);
  const toggle = () => {
    if (!api) return;
    const next = !on;
    autoPrepare.set(api, kind, source, language, next, there).then(() => haptic.tap(), (e: unknown) => {
      Alert.alert(next ? "Couldn't turn on preparing" : "Couldn't turn off preparing", e instanceof ApiError ? e.message : failureText(e, { next: 'Try again.' }));
    });
  };
  return { on, toggle, available: !!api };
}
