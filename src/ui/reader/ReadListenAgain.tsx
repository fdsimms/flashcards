import React, { useCallback, useState } from 'react';
import { View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import type { Api, PastText } from '../../reader/api';
import { prefs } from '../../reader/storage';
import { listenAgainPlay } from '../../reader/relisten';
import { Button, Card, Help, Text, TextButton } from '../kit';
import { Reveal } from '../motion';
import { space, type, useTheme } from '../theme';

/**
 * Listen's Hear again card (ListenTab, at the top of Lessons): finished texts due to be heard again
 * (server relisten.py), one to three, offered once 3 study days after each was read, or three times
 * at 1, 4 and 10 days, or not at all (Settings, Read & Listen, Hear texts again). The card says they
 * come from your reading, since the texts are the ones read on the Read tab. Play plays them all one
 * after another with the words hidden, the first listen of each counted when it's heard through.
 * Not now hides the card until the tab is opened again. A single text can also be played from Past
 * texts (a text played to its end there counts as heard again).
 * Nothing here grades a card or counts as a reading.
 */
export function ReadListenAgain({ api, onPlay }: { api: Api; onPlay: (texts: PastText[]) => void }) {
  const c = useTheme();
  const [texts, setTexts] = useState<PastText[]>([]);
  const [hidden, setHidden] = useState(false);

  // Asked each time the tab comes into view, so a text just heard through drops off the card. A
  // server that can't be reached, or an older one with no such route, just shows no card.
  useFocusEffect(useCallback(() => {
    let live = true;
    setHidden(false);
    // Read here, each time the tab shows, so changing the setting takes effect on return.
    const wanted = prefs().listenAgain;
    if (wanted === 0) setTexts([]);
    else api.relisten(wanted).then((due) => { if (live) setTexts(due); }, () => { if (live) setTexts([]); });
    return () => { live = false; };
  }, [api]));

  if (hidden || texts.length === 0) return null;
  const play = listenAgainPlay(texts.length);
  return (
    <Reveal>
      <Card>
        <Text accessibilityRole="header" style={{ ...type.title, fontSize: 20, color: c.text }}>From your reading</Text>
        <View style={{ gap: space.xs }}>
          <Help>{texts.length === 1 ? '1 text is ready to hear again, with the words hidden.' : `${texts.length} texts are ready to hear again, with the words hidden.`}</Help>
          {texts.map((t) => <Text key={t.id} style={{ ...type.subhead, color: c.text }}>{t.title}</Text>)}
        </View>
        <Button label={play} accessibilityLabel={`${play}, with the words hidden`} onPress={() => onPlay(texts)} />
        <TextButton label="Not now" accessibilityLabel="Not now, hide Hear again until you come back to this screen" onPress={() => setHidden(true)} />
      </Card>
    </Reveal>
  );
}
