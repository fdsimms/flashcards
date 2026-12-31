import React, { useMemo } from 'react';
import { View } from 'react-native';
import { PENCIL, QUESTION, SQUARE, wordAlone } from '../../reader/picture/pairParts';
import { drawnWord, PAIR_WORDS, type Drew, type PairWord } from '../../reader/picture/tonePairs';
import { Text } from '../kit';
import { radius, smooth, space, type, usePaper } from '../theme';
import { Falling, Layer } from './PictureView';

/** A word's drawing on its paper: one of the two at the top, as wide as its half and with a caption, or `size` across beside a word, which says what it is. */
export function WordPicture({ word, size, caption, label }: { word: PairWord; size?: number; caption?: string; label?: string }) {
  const xml = useMemo(() => wordAlone(word), [word]);
  return <Framed size={size} caption={caption} label={label}><Layer xml={xml} /></Framed>;
}

/** The friend's drawing: a pencil on an empty paper until the word is said, then what they heard, falling into place. */
export function TheirDrawing({ word, drew, name }: { word: PairWord; drew: Drew | null; name: string }) {
  const heard = drew && drawnWord(word, drew);
  const xml = useMemo(() => (heard ? wordAlone(heard) : null), [heard]);
  const label = `${name}'s drawing: ${heard ? PAIR_WORDS[heard].drawn : drew ? 'a question mark' : 'nothing yet'}`;
  return (
    <Framed waiting={!heard} caption={`${name}'s drawing`} label={label}>
      {xml ? <Falling key={xml} xml={xml} /> : <Layer xml={drew ? QUESTION : PENCIL} />}
    </Framed>
  );
}

function Framed({ size, waiting, caption, label, children }: { size?: number; waiting?: boolean; caption?: string; label?: string; children: React.ReactElement }) {
  const c = usePaper();
  return (
    <View accessible={!!label} accessibilityElementsHidden={!label} accessibilityRole="image" accessibilityLabel={label} style={size ? undefined : { flex: 1, gap: space.xs }}>
      <View
        style={{
          width: size ?? '100%', aspectRatio: 1, borderRadius: size ? radius.m : radius.l, ...smooth, overflow: 'hidden',
          borderWidth: 1.5, borderColor: waiting ? c.textTertiary : c.border, borderStyle: waiting ? 'dashed' : 'solid',
        }}
      >
        <Layer xml={SQUARE} />
        {children}
      </View>
      {caption ? <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary, textAlign: 'center' }}>{caption}</Text> : null}
    </View>
  );
}
