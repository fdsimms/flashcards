import React from 'react';
import { View } from 'react-native';
import { BANDS, EDGE, PAD_HEIGHT, PAD_TOP } from '../../reader/picture/pad';
import { stageBands, type Stage } from '../../reader/picture/stage';

/** The colors a picture goes on in behind it, out to the edges of a page that's wider than it is. */
function Bands({ bands }: { bands: readonly { color: string; tall: number }[] }) {
  return <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 }}>{bands.map((b, i) => <View key={i} style={{ flex: b.tall, backgroundColor: b.color }} />)}</View>;
}
/** Behind the place of a role-play. */
export const StageBands = ({ stage }: { stage: Stage }) => <Bands bands={stageBands(stage)} />;
/** Behind the tutor's table: her wall, its edge and the top of it. `only`: the pad alone. */
export const PadBands = ({ only }: { only: boolean }) => (
  <Bands bands={[...(only ? [] : [{ color: BANDS.wall, tall: EDGE.top }]), { color: BANDS.edge, tall: EDGE.top + EDGE.deep - (only ? PAD_TOP : EDGE.top) }, { color: BANDS.table, tall: PAD_HEIGHT - EDGE.top - EDGE.deep }]} />
);
