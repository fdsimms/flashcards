import React from 'react';
import { useWindowDimensions, View } from 'react-native';
import { factOf, type Placed } from '../../reader/picture/picture';
import { THINGS } from '../../reader/picture/things';
import { Text } from '../kit';
import { Reveal } from '../motion';
import { space, type, useTheme } from '../theme';
import { ThingPicture } from './PictureView';

type Held = readonly { thing: Placed; held: readonly Placed[] }[];

const several = (waiting: Held) => waiting.length > 1 || !!THINGS[waiting[0]!.thing.thing].many;
/** Over what waits to be put in the friend's drawing. */
export const waitingTitle = (waiting: Held): string => (several(waiting) ? 'Where do they go?' : 'Where does it go?');

/** With less than this beside the drawing, the words under the title would be a word a line. */
const ROOM_FOR_WORDS = 360;
const ONE = 72, SOME = 48, SMALL = 40;

/** What the friend has been told of but not the place of, beside their drawing until it's said. `small`: under it, where there's less room. */
export function Waiting({ waiting, name, small }: { waiting: Held; name: string; small: boolean }) {
  const c = useTheme();
  const { width } = useWindowDimensions();
  const alone = waiting.length === 1;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: small ? 'center' : 'flex-start', gap: space.s }}>
      {waiting.map(({ thing, held }) => (
        <Reveal key={thing.thing}>
          <View accessible accessibilityRole="image" accessibilityLabel={`Waiting: ${[thing, ...held].map((p) => factOf(p)).join(' ')}`}>
            <ThingPicture thing={thing} held={held} size={small ? SMALL : alone ? ONE : SOME} />
          </View>
        </Reveal>
      ))}
      {small || !alone || width < ROOM_FOR_WORDS ? null : (
        <Text style={{ ...type.footnote, color: c.textSecondary, flex: 1 }}>{several(waiting) ? `Say where they are and ${name} draws them there.` : `Say where it is and ${name} draws it there.`}</Text>
      )}
    </View>
  );
}
