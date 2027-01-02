import { useFocusEffect } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Alert, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import type { Language } from '../../reader/api';
import { foundBy } from '../../reader/picture/differing';
import type { ChatPicture } from '../../reader/picture/games';
import { layOut } from '../../reader/picture/layout';
import { eveningOf, moodIn as moodAtBar } from '../../reader/picture/meeting';
import { pageNow, tutorMood } from '../../reader/picture/lesson';
import { drillMood, drillPage } from '../../reader/picture/drill';
import { padMood, playPage, thereMood } from '../../reader/picture/play';
import { roomNow } from '../../reader/picture/moving';
import { moodIn as moodAtStall, saleNow } from '../../reader/picture/selling';
import { standing } from '../../reader/picture/stallParts';
import type { Chat } from '../../reader/situations';
import { unfinishedIn, unfinishedRow, type Unfinished } from '../../reader/unfinished';
import { dropUnfinished, loadUnfinished } from '../../reader/unfinishedStorage';
import { haptic } from '../haptics';
import { CloseButton, Icon, Section, Tappable, Text } from '../kit';
import { hairline, radius, smooth, space, type, useTheme } from '../theme';
import { BarView } from './BarView';
import { FriendBadge } from './JustTalkCard';
import { DrillPad } from './DrillPad';
import { PadView } from './PadView';
import { PictureView } from './PictureView';
import { PlayPad } from './PlayPad';
import { StageView } from './StageView';
import { StallView } from './StallView';

const BADGE = 48;

/**
 * The conversations left partway (src/reader/unfinished.ts), over what there is to start in Situations: the picture as it was left, and a tap goes
 * on from there (the owner's choice, 2 January 2027, from a mock, when leaving one lost it).
 */
export function UnfinishedRows({ language, now, dayStartsAtHour, onOpen }: { language: Language; now: Date; dayStartsAtHour: number; onOpen: (one: Unfinished) => void }) {
  const [all, setAll] = useState<Unfinished[]>([]);
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadUnfinished().then((list) => { if (live) setAll(list); });
    return () => { live = false; };
  }, []));
  const list = unfinishedIn(all, language, now.getTime());
  const remove = (one: Unfinished) => Alert.alert('Remove this conversation?', `You won't be able to keep talking from here.${one.chat.soFar ? " The feedback you've had stays in Past conversations." : ''}`, [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Remove', style: 'destructive', onPress: () => { setAll((l) => l.filter((u) => u.started !== one.started)); void dropUnfinished(one.started); } },
  ]);
  if (!list.length) return null;
  return (
    <Section title="Not finished">
      {list.map((one) => <Row key={one.started} one={one} now={now} dayStartsAtHour={dayStartsAtHour} onOpen={() => onOpen(one)} onRemove={() => remove(one)} />)}
    </Section>
  );
}

/** What a row's words need beside its picture, at the usual text size. With less, they go under it, so a long word isn't broken. */
const WORDS_ROOM = 95;

function Row({ one, now, dayStartsAtHour, onOpen, onRemove }: { one: Unfinished; now: Date; dayStartsAtHour: number; onOpen: () => void; onRemove: () => void }) {
  const c = useTheme();
  const { fontScale } = useWindowDimensions();
  const { title, what, when } = unfinishedRow(one, now, dayStartsAtHour);
  const edge = { borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, ...smooth } as const;
  const small = { ...type.subhead, color: c.textSecondary } as const;
  return (
    <View style={{ ...edge, backgroundColor: c.surface, borderRadius: radius.l, flexDirection: 'row', alignItems: 'center', paddingRight: space.xs }}>
      <Tappable
        onPress={() => { haptic.tap(); onOpen(); }}
        accessibilityRole="button"
        accessibilityLabel={`${title}. ${what}. ${when}`}
        scaleTo={0.985}
        style={{ flex: 1, flexDirection: 'row', flexWrap: one.chat.picture ? 'wrap' : 'nowrap', alignItems: 'center', gap: space.m, padding: space.m, paddingRight: 0 }}
      >
        {one.chat.picture ? <AsLeft chat={one.chat} picture={one.chat.picture} style={{ ...edge, width: '40%', maxWidth: 180, borderRadius: radius.m }} /> : one.chat.friend ? <FriendBadge language={one.chat.language} size={BADGE} /> : (
          <View style={{ width: BADGE, height: BADGE, borderRadius: radius.pill, backgroundColor: c.accentFill, alignItems: 'center', justifyContent: 'center' }}><Icon name="bubble.left.and.bubble.right.fill" size={20} color={c.accentInk} /></View>
        )}
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: one.chat.picture ? WORDS_ROOM * fontScale : 0, gap: 2 }}>
          <Text style={{ ...type.headline, color: c.text }}>{title}</Text>
          <Text numberOfLines={2} style={small}>{what}</Text>
          <Text style={small}>{when}</Text>
        </View>
      </Tappable>
      <CloseButton label={`Remove ${what}`} onPress={onRemove} />
    </View>
  );
}

/** The picture as it was when the conversation stopped. */
function AsLeft({ chat, picture, style }: { chat: Chat; picture: ChatPicture; style: StyleProp<ViewStyle> }) {
  return useMemo(() => {
    const lines = { lines: chat.lines };
    if (picture.game === 'meet') return <BarView meeting={picture} now={eveningOf(lines, picture)} mood={moodAtBar(lines)} style={style} />;
    if (picture.game === 'shop') return <StallView stall={picture.stall} stood={standing(picture.stall, saleNow(lines, picture).counter)} mood={moodAtStall(lines)} style={style} />;
    if (picture.game === 'lesson') return <PadView page={pageNow(lines, picture, false)} mood={tutorMood(lines)} style={style} />;
    if (picture.game === 'play') return picture.back ? <PlayPad page={playPage(lines, picture)} play={picture} mood={padMood(lines, picture)} style={style} /> : <StageView stage={picture.stage} drawings={picture.drawings} mood={thereMood(lines, picture)} style={style} />;
    if (picture.game === 'drill') return <DrillPad page={drillPage(lines, picture)} drill={picture} mood={drillMood(lines)} style={style} />;
    if (picture.game === 'move') return <PictureView spots={layOut(roomNow(lines, picture), layOut(picture.things))} mine style={style} />;
    return <PictureView spots={layOut(picture.things)} mine rings={picture.game === 'differ' ? new Set(foundBy(lines, picture)) : undefined} style={style} />;
  }, [chat.lines, picture]); // eslint-disable-line react-hooks/exhaustive-deps
}
