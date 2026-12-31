import React, { useCallback } from 'react';
import { View } from 'react-native';
import type { AskedWord } from '../../reader/picture/asked';
import { Text } from '../kit';
import { PlayDot } from '../PlayCircle';
import { hairline, space, type, useTheme } from '../theme';
import { useSoundingButton } from '../useSoundingButton';
import { ADD_NOTE, AddWord, type AddingWords } from './AddWord';
import { ThingPicture } from './PictureView';
import type { LineLook } from './SituationLineResult';

/** How it went for a picture: each thing the learner asked the name of, with its word to hear and to add to the deck. */
export function AskedWords({ words, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { words: readonly AskedWord[] }) {
  const c = useTheme();
  if (!words.length) return null;
  const back = words.filter((w) => w.comesBack).length;
  const small = { ...type.footnote, color: c.textSecondary } as const;
  return (
    <View style={{ gap: space.m }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>Words you asked for</Text>
      {words.map((w, i) => <Asked key={`${i} ${w.word}`} asked={w} first={!i} look={look} lang={lang} voice={voice} {...adding} />)}
      {back ? <Text style={small}>{back === words.length ? 'What you asked for comes up more in your next pictures.' : 'Some of these come up more in your next pictures.'}</Text> : null}
      {adding.onAdd && words.some((w) => !adding.inDeck(w.word)) ? <Text style={small}>{ADD_NOTE}</Text> : null}
    </View>
  );
}

function Asked({ asked: { seen, word, meaning, used }, first, look, lang, voice, ...adding }: Pick<LineLook, 'look' | 'lang' | 'voice'> & AddingWords & { asked: AskedWord; first: boolean }) {
  const c = useTheme();
  const { playing, loading, tap } = useSoundingButton();
  // The voice stops itself when another line takes the turn; there's nothing of this one's own to stop.
  const stop = useCallback(() => undefined, []);
  const waits = voice.recordingLine !== null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.m, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border, paddingTop: first ? 0 : space.m }}>
      <ThingPicture thing={seen} />
      <View style={{ flex: 1, gap: space.xs, alignItems: 'flex-start' }}>
        <Text accessibilityLanguage={lang} style={{ ...look, color: c.text }}>{word}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{meaning}</Text>
        {used ? <Text style={{ ...type.footnote, color: c.goodInk }}>{used === 'next' ? 'You used it in your next line.' : 'You used it later on.'}</Text> : null}
        <AddWord word={word} english={meaning} label="Add to deck" {...adding} />
      </View>
      <View pointerEvents={waits ? 'none' : 'auto'} accessibilityElementsHidden={waits} style={{ opacity: waits ? 0.45 : 1 }}>
        <PlayDot label={`Play ${word}`} playing={playing} loading={loading} onPress={() => tap(() => { voice.claim(stop); return voice.play(word); })} />
      </View>
    </View>
  );
}
