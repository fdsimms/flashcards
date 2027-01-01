import React, { useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { Language } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { gameAbout, gameTitle } from '../../reader/picture/games';
import type { Evening, Who } from '../../reader/picture/meeting';
import type { Mood } from '../../reader/picture/people';
import { BAR_SAMPLE } from '../../reader/picture/samples';
import { BarView } from './BarView';
import { GameRow } from './PictureStart';

const MOODS: Record<Who, Mood> = { stranger: 'talking', friend: 'listening' };
/** As it begins, and with two of the bubbles filled. */
const EMPTY: Evening = { known: new Set(), heard: [], here: false, told: {} }, HALF: Evening = { ...EMPTY, known: new Set(['work', 'loves']) };

/** The bar with somebody at it, always the same one, so who there is to meet isn't given away. */
export function BarExample({ language, half, style }: { language: Language; half?: boolean; style?: StyleProp<ViewStyle> }) {
  const sample = useMemo(() => ({ ...BAR_SAMPLE, language }), [language]);
  return <BarView meeting={sample} now={half ? HALF : EMPTY} moods={MOODS} style={style} />;
}

export const barHow = (language: Language): string[] => [
  "Find out their name, where they're from, what they do, something they love and something they can't stand.",
  "They ask about you too. You'll see what they understood.",
  `Then ${friendRoles(language).name} comes over, and you introduce them.`,
  'Not sure what to ask? Tap an empty bubble.',
];

/** Its row in Situations' list. */
export function BarRow({ language, onPress }: { language: Language; onPress: () => void }) {
  return <GameRow title={gameTitle('meet', language)} about={gameAbout('meet', language)} onPress={onPress} picture={(style) => <BarExample half language={language} style={style} />} />;
}
