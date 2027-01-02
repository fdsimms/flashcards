import React, { useEffect, useState } from 'react';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { knownThings, lowOnNew } from '../../tools/pictureWords';
import { Text } from '../kit';
import { type, useTheme } from '../theme';
import type { ToolScreenProps } from './index';

/** On the start screen of a game with pictures: says so once few of the words in them are still new, which is when to have more drawn. Nothing until then, or when the deck can't be read. */
export function PicturesLow({ repo, language }: { repo: ToolScreenProps['repo']; language: Language }) {
  const c = useTheme();
  const [low, setLow] = useState<{ language: Language; said: string | null } | null>(null);
  useEffect(() => {
    let here = true;
    void Promise.all([repo.listNotes(), repo.listCards()])
      .then(([notes, cards]) => { if (here) setLow({ language, said: lowOnNew(LANGUAGES[language].name, knownThings(language, notes, cards)) }); })
      .catch(() => undefined);
    return () => { here = false; };
  }, [repo, language]);
  return low?.language === language && low.said ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center', maxWidth: 340 }}>{low.said}</Text> : null;
}
