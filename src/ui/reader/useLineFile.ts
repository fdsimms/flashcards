import { File, Paths } from 'expo-file-system';
import { useEffect, useRef, useState } from 'react';
import { failureText } from '../../core/failure';
import type { Api } from '../../reader/api';

/**
 * A text's line as it was said, as a file on the phone, for the pitch line (PitchLine, which reads
 * only local files) and Compare: the line's own recording where the text is kept offline, else its
 * clip from the server (`api.lineClip`: a Read & Listen text's recording, a podcast's line cut from the
 * episode), kept in the caches folder while the screen is open and deleted when it closes. Normal speed
 * always, as the clip is. Nothing while `textId` or `line` is null.
 */
export function useLineFile(api: Api, textId: number | null, line: number | null): { uri: string | null; error: string | null } {
  const [got, setGot] = useState<{ key: string; uri: string | null; error: string | null } | null>(null);
  const made = useRef(new Set<string>());
  const key = textId === null || line === null ? null : `${textId}:${line}`;

  useEffect(() => {
    if (textId === null || line === null) return;
    const mine = `${textId}:${line}`;
    let current = true;
    void (async () => {
      try {
        // A text kept for offline already has the line as a file, with no passphrase to send.
        const kept = api.audioSource(textId, line, 1);
        if (kept && typeof kept === 'object' && !kept.headers && kept.uri?.startsWith('file:')) {
          if (current) setGot({ key: mine, uri: kept.uri, error: null });
          return;
        }
        const file = new File(Paths.cache, `line-${textId}-${line}.mp3`);
        if (!file.exists) {
          const bytes = await api.lineClip(textId, line);
          file.create({ overwrite: true });
          await file.write(bytes);
          made.current.add(file.uri);
        }
        if (current) setGot({ key: mine, uri: file.uri, error: null });
      } catch (e) {
        if (current) setGot({ key: mine, uri: null, error: failureText(e, { what: "Couldn't fetch the line's recording, so there's no pitch line.", next: 'Try again once your server can be reached.' }) });
      }
    })();
    return () => { current = false; };
  }, [api, textId, line]);

  useEffect(() => () => {
    for (const uri of made.current) {
      try { new File(uri).delete(); } catch { /* already gone */ }
    }
  }, []);

  return got && got.key === key ? { uri: got.uri, error: got.error } : { uri: null, error: null };
}
