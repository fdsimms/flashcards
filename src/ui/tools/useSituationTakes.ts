import { File } from 'expo-file-system';
import { useEffect, useMemo, useRef } from 'react';
import { everyFile, NO_TAKES, onlyLines, withLineBack, withLineSent, withTake, type TakesChange } from '../../reader/situationTakes';

/**
 * What the owner said in a conversation, as the microphone recorded it (src/reader/situationTakes.ts), for How
 * it went to play back beside the corrected line, or one said almost level (useLevelLines.ts). The files are in the
 * phone's caches folder, sent nowhere, and deleted as soon as they aren't needed: with the next line, once the feedback
 * has come and there's nothing to say about how a line went, and all of them when the conversation is left.
 */
export function useSituationTakes() {
  const takes = useRef(NO_TAKES);
  useEffect(() => () => remove(everyFile(takes.current)), []);
  return useMemo(() => {
    const change = (next: TakesChange) => { takes.current = next.takes; remove(next.drop); };
    return {
      /** The microphone closed, having heard `text`. */
      heard: (uri: string, text: string) => change(withTake(takes.current, { uri, text })),
      /** `line` was sent as the conversation's line `index`. */
      sent: (index: number, line: string) => change(withLineSent(takes.current, index, line)),
      /** Sending line `index` failed, and it's back in the box. */
      back: (index: number) => { takes.current = withLineBack(takes.current, index); },
      /** The feedback came: only these lines' are kept. */
      keepOnly: (indexes: number[]) => change(onlyLines(takes.current, indexes)),
      /** A line's own file, or undefined for one typed or fixed by hand. */
      of: (index: number): string | undefined => takes.current.byLine[index]?.uri,
    };
  }, []);
}

function remove(uris: string[]) {
  for (const uri of uris) {
    try {
      const f = new File(uri);
      if (f.exists) f.delete();
    } catch { /* already gone */ }
  }
}
