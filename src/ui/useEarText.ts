import { useEffect, useState } from 'react';
import type { Api, EarText, Language } from '../reader/api';

/**
 * The easy text waiting to be listened to in `language` (`Api.earText`), for the day's plan: undefined until
 * it's known, null for none. Asked once a study day per language and only while `wanted`, since asking has
 * the server write one when none is waiting, which costs a text and its recording.
 */
export function useEarText(api: Pick<Api, 'earText'> | null | undefined, language: Language | null, day: string, wanted: boolean): EarText | null | undefined {
  const [got, setGot] = useState<{ language: Language; day: string; text: EarText | null }>();
  const known = got?.language === language && got.day === day;
  useEffect(() => {
    if (!api || !language || !wanted || known) return;
    let live = true;
    // Out of reach, or a server from before it: the plan picks something else.
    api.earText(language).then((text) => text, () => null).then((text) => { if (live) setGot({ language, day, text }); });
    return () => { live = false; };
  }, [api, language, day, wanted, known]);
  if (!api || !language || !wanted) return null;
  return known ? got.text : undefined;
}
