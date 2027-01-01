import React, { useMemo } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import type { Language } from '../../reader/api';
import { friendRoles } from '../../reader/justTalk';
import { gameAbout, gameTitle } from '../../reader/picture/games';
import type { Evening } from '../../reader/picture/meeting';
import { newTab } from '../../reader/picture/orders';
import type { Mood } from '../../reader/picture/people';
import { BAR_SAMPLE, BAR_SAMPLE_DISH } from '../../reader/picture/samples';
import { BarView } from './BarView';
import { GameRow } from './PictureStart';

const MOODS: Record<'stranger' | 'friend', Mood> = { stranger: 'talking', friend: 'listening' };
/** As it begins, and with two of the bubbles filled and something to eat. */
const TAB = newTab({ ...BAR_SAMPLE, language: 'th' });
const EMPTY: Evening = { known: new Set(), recalled: {}, heard: [], here: false, told: {}, tab: TAB }, HALF: Evening = { ...EMPTY, known: new Set(['work', 'loves']), tab: { ...TAB, dishes: [BAR_SAMPLE_DISH] } };

/** The bar with somebody at it, always the same one, so who there is to meet isn't given away. */
export function BarExample({ language, half, style }: { language: Language; half?: boolean; style?: StyleProp<ViewStyle> }) {
  const sample = useMemo(() => ({ ...BAR_SAMPLE, language }), [language]);
  return <BarView meeting={sample} now={half ? HALF : EMPTY} moods={MOODS} style={style} />;
}

export const barHow = (language: Language): string[] => [
  "Find out their name, where they're from, what they do, what they love and what they can't stand.",
  "They ask about you too. You'll see what they understood.",
  `Then ${friendRoles(language).name} comes over, and you introduce them.`,
  'Tap the menu to order something, or an empty bubble for a way to ask.',
];

/** Its row in Situations' list. */
export function BarRow({ language, onPress }: { language: Language; onPress: () => void }) {
  return <GameRow title={gameTitle('meet', language)} about={gameAbout('meet', language)} onPress={onPress} picture={(style) => <BarExample half language={language} style={style} />} />;
}
