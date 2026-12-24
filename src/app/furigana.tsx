import React from 'react';
import { useApp } from '../ui/AppContext';
import { FuriganaSettings } from '../ui/FuriganaSettings';
import { OnTable } from '../ui/look';

/** Settings > Furigana: where a Japanese word's reading is set above its kanji. */
export default function FuriganaRoute() {
  const { repo, wanikani } = useApp();
  return <OnTable><FuriganaSettings repo={repo} wanikaniOn={!!wanikani.on} /></OnTable>;
}
