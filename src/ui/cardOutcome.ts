import { createContext, useContext, useLayoutEffect, useMemo, useState } from 'react';

/** How one `Status` on a card says an answer went. */
export type Tone = 'good' | 'warn' | 'bad';

/** Where a `Status` reports its tone to the card it's on. Returns how to take it back. */
export const CardOutcome = createContext<((tone: Tone) => () => void) | null>(null);

/** `undefined` while there's nothing to say yet. */
export function useReportTone(tone: Tone | undefined) {
  const report = useContext(CardOutcome);
  useLayoutEffect(() => (tone ? report?.(tone) : undefined), [report, tone]);
}

/** Whether a card was answered right: every `Status` on it is good, and there is one. */
export function useCardOutcome() {
  const [tones, setTones] = useState<Tone[]>([]);
  const report = useMemo(() => (tone: Tone) => {
    setTones((all) => [...all, tone]);
    return () => setTones((all) => {
      const at = all.indexOf(tone);
      return all.filter((_, i) => i !== at);
    });
  }, []);
  return { report, right: tones.length > 0 && tones.every((t) => t === 'good') };
}
