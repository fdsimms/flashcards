import React, { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import type { Api, GlossLanguage, PastText } from '../../reader/api';
import { pastItem } from '../../reader/audioQueue';
import { pastMeta } from '../../reader/browse';
import { prefs } from '../../reader/storage';
import { listenAgainPlay } from '../../reader/relisten';
import { useApp } from '../AppContext';
import { Reveal } from '../motion';
import { useQueueMenu } from '../useQueueMenu';
import { Cover, CoverRow, useCoverTint } from './Cover';

/**
 * Listen's Hear again row (ListenMedia): finished texts due to be heard again (server relisten.py), one to
 * three, offered once 3 study days after each was read, or three times at 1, 4 and 10 days, or not
 * at all (Settings, Read & Listen, Hear texts again). A cover plays that text with the words
 * hidden; Play plays them all one after another, the first listen of each counted when it's heard
 * through. Pressing and holding a cover offers Up Next's Play Now, Play Next and Play Later (useQueueMenu; a
 * text played to its end there counts as heard again, as from Past texts) and Not now, which hides the row
 * until the tab is opened again. `language` is the shelf's, which is the one the server lists these for.
 * Nothing here grades a card or counts as a reading.
 */
export function ReadListenAgain({ api, language, onPlay }: { api: Api; language: GlossLanguage; onPlay: (texts: PastText[]) => void }) {
  const { reader } = useApp();
  const queueMenu = useQueueMenu();
  const [texts, setTexts] = useState<PastText[]>([]);
  const [hidden, setHidden] = useState(false);

  // Asked each time the home comes into view, so a text just heard through drops off the row. A
  // server that can't be reached, or an older one with no such route, just shows no row.
  useFocusEffect(useCallback(() => {
    let live = true;
    setHidden(false);
    // Read here, each time the home shows, so changing the setting takes effect on return.
    const wanted = prefs().listenAgain;
    if (wanted === 0) setTexts([]);
    else api.relisten(wanted).then((due) => { if (live) setTexts(due); }, () => { if (live) setTexts([]); });
    return () => { live = false; };
  }, [api]));

  if (hidden || texts.length === 0) return null;
  const now = new Date();
  return (
    <Reveal>
      <CoverRow title="Hear again" action={{ label: listenAgainPlay(texts.length), accessibilityLabel: `${listenAgainPlay(texts.length)}, with the words hidden`, onPress: () => onPlay(texts) }}>
        {texts.map((t) => <HearAgainCover key={t.id} text={t} meta={pastMeta({ read_at: t.read_at, rating: null }, now, reader.dayStartsAtHour)} onPlay={() => onPlay([t])} onHold={() => queueMenu(pastItem(t, language), [{ label: 'Not now', onPress: () => setHidden(true) }], 'Not now hides Hear again until you come back to this screen.')} />)}
      </CoverRow>
    </Reveal>
  );
}

function HearAgainCover({ text, meta, onPlay, onHold }: { text: PastText; meta: string; onPlay: () => void; onHold: () => void }) {
  return (
    <Cover
      tint={useCoverTint(text.id)}
      kind="Words hidden"
      title={text.title}
      meta={meta}
      onPress={onPlay}
      onLongPress={onHold}
      accessibilityLabel={`"${text.title}". ${meta}. Plays with the words hidden. Touch and hold for more.`}
    />
  );
}
