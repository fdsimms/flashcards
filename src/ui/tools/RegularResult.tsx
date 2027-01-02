import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import type { Evening } from '../../reader/picture/meeting';
import { nextTime, type Regular } from '../../reader/picture/regulars';
import { wentAgain, type RememberedRow } from '../../reader/picture/remembered';
import type { Meeting } from '../../reader/picture/strangers';
import { loadRegulars } from '../../reader/regularsStorage';
import { useApp } from '../AppContext';
import { Tag, Text } from '../kit';
import { hairline, space, type, useTheme } from '../theme';
import { FactTile } from './FactTile';

/** How it went with somebody met before: how much of them was remembered, telling the friend (`tell`), and each of the five things as it is now, with what had changed. */
export function RegularResult({ meeting, now, tell }: { meeting: Meeting; now: Evening; tell: React.ReactNode }) {
  const c = useTheme();
  const { title, rows } = wentAgain(now, meeting);
  return (
    <>
      <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.l }}>
        <Text accessibilityRole="header" style={{ ...type.title, color: c.text, textAlign: 'center' }}>{title}</Text>
        {tell}
      </View>
      <View style={{ gap: space.m }}>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>{`About ${meeting.name}`}</Text>
        {rows.map((row) => <Row key={row.fact} meeting={meeting} {...row} />)}
      </View>
    </>
  );
}

function Row({ meeting, fact, title, isNew, said }: RememberedRow & { meeting: Meeting }) {
  const c = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: space.m }}>
      <FactTile meeting={meeting} fact={fact} />
      <View accessible accessibilityLabel={`${title}${isNew ? ', new' : ''}. ${said}`} style={{ flex: 1, gap: space.xs }}>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.s, rowGap: space.xs }}>
          <Text style={{ ...type.body, fontWeight: '600', color: c.text, flexShrink: 1 }}>{title}</Text>
          {isNew ? <Tag text="New" color={c.accentInk} fill={c.accentFill} /> : null}
        </View>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{said}</Text>
      </View>
    </View>
  );
}

/** When somebody just talked with can be met again, read from who's kept, so it's still right when the conversation is opened again later. */
export function SeeAgain({ meeting }: { meeting: Meeting }) {
  const c = useTheme();
  const { repo } = useApp();
  const [kept, setKept] = useState<{ all: Regular[]; hour: number }>();
  useEffect(() => {
    let live = true;
    void Promise.all([loadRegulars(), repo.collectionSettings().then((s) => s.dayStartsAtHour, () => DAY_STARTS_AT_HOUR)]).then(([all, hour]) => { if (live) setKept({ all, hour }); });
    return () => { live = false; };
  }, [repo]);
  const said = kept && nextTime(kept.all, meeting, new Date(), kept.hour);
  return said ? <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center', borderTopWidth: hairline, borderTopColor: c.border, paddingTop: space.l }}>{said}</Text> : null;
}
