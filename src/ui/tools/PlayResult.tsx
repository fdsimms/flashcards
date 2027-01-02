import React, { useEffect, useMemo, useState } from 'react';
import { Alert, View } from 'react-native';
import { SvgXml } from 'react-native-svg';
import { DAY_STARTS_AT_HOUR } from '../../core/config';
import { failureText } from '../../core/failure';
import type { SituationFeedback } from '../../reader/api';
import { TUTOR } from '../../reader/picture/lesson';
import { fixesWent, goalsDone, type RolePlay } from '../../reader/picture/play';
import { dueSaid, wentIn, type PlayDone } from '../../reader/picture/playRecord';
import { drawingAlone, named } from '../../reader/picture/stage';
import { tellLesson } from '../../reader/picture/tellFriend';
import { loadPlays } from '../../reader/playRecordStorage';
import type { Chat } from '../../reader/situations';
import { useApp } from '../AppContext';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { Help, Icon, Text, TextButton } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, useTheme } from '../theme';
import { TellFriend } from './BarResult';
import { Said } from './PictureResultParts';
import type { LineLook } from './SituationLineResult';

/**
 * How a role-play with the tutor went (src/reader/picture/play.ts), over how its lines did: what got done, which the learner can put right, since
 * Claude judges it (the owner's choice, 2 January 2027); the lines gone over; when to do it again; and the drawings Claude made for it, each with
 * a way to say that it looks wrong (the same day, over asking before one is used).
 */
export function PlayResult({ chat, play, feedback, at, onTell, onGoal, look, lang, voice }: Pick<LineLook, 'look' | 'lang' | 'voice'> & { chat: Chat; play: RolePlay; feedback: SituationFeedback; /** When the feedback came, which its record is under. */ at?: number; onTell?: () => void; onGoal?: (goal: number) => void }) {
  const c = useTheme();
  const { done, fixes } = useMemo(() => ({ done: goalsDone(chat, play), fixes: fixesWent(chat, play).filter((f) => f.how) }), [chat, play]);
  const next = useNext(at, play, feedback);
  const label = { ...type.subhead, fontWeight: '600', color: c.textSecondary } as const;
  return (
    <View style={{ gap: space.l, borderBottomWidth: hairline, borderBottomColor: c.border, paddingBottom: space.xl, marginBottom: space.m }}>
      <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center', backgroundColor: c.surface, borderRadius: radius.l, ...smooth, borderWidth: hairline, borderColor: c.cards?.edge ?? c.border, padding: space.l, gap: space.s }}>
        <Text accessibilityRole="header" style={{ ...type.title, color: c.text }}>{play.title}</Text>
        <View>
          {play.goals.map((goal, i) => <Goal key={goal} goal={goal} done={done.includes(i + 1)} first={!i} onPress={onGoal && (() => onGoal(i + 1))} />)}
        </View>
        {onGoal ? <Help>Tap one to change whether you got it done.</Help> : null}
      </View>
      {fixes.length ? (
        <View style={{ gap: space.m }}>
          <Text style={label}>{`What you went over with ${TUTOR.name}`}</Text>
          {fixes.map(({ fix, how }, i) => (
            <View key={i} style={{ gap: space.xs, borderTopWidth: i ? hairline : 0, borderTopColor: c.border, paddingTop: i ? space.m : 0 }}>
              <Said line={fix.right} english={fix.english} plain={!fix.english} language={chat.language} look={look} lang={lang} voice={voice} />
              <Text style={{ ...type.footnote, fontWeight: '600', color: how === 'own' ? c.goodInk : c.warningInk }}>{how === 'own' ? 'Fixed on your own' : 'Fixed with help'}</Text>
            </View>
          ))}
        </View>
      ) : null}
      {next ? (
        <View style={{ gap: space.xs }}>
          <Text style={label}>Do it again</Text>
          <Text style={{ ...type.body, fontWeight: '600', color: c.text }}>{next.when}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary }}>{NEXT[next.went]}</Text>
        </View>
      ) : null}
      <Drawings play={play} />
      {onTell ? <TellFriend {...tellLesson(chat.language, 'where you went')} onPress={onTell} /> : null}
    </View>
  );
}

const NEXT: Record<ReturnType<typeof wentIn>, string> = {
  help: 'It comes back soon, because parts of it needed help.',
  nearly: 'You nearly had all of it.',
  own: 'It went well, so it waits longer this time.',
};

/** When to do this one again, from its record: nothing for one that has been done since, or kept from before there was one. */
function useNext(at: number | undefined, play: RolePlay, feedback: SituationFeedback): { when: string; went: ReturnType<typeof wentIn> } | null {
  const { repo } = useApp();
  const [kept, setKept] = useState<{ one: PlayDone | undefined; hour: number }>();
  useEffect(() => {
    let live = true;
    void Promise.all([loadPlays(), repo.collectionSettings().then((s) => s.dayStartsAtHour, () => DAY_STARTS_AT_HOUR)]).then(([all, hour]) => { if (live) setKept({ one: all.find((p) => p.at === at), hour }); });
    return () => { live = false; };
  }, [repo, at, play, feedback]);
  return kept?.one ? { when: dueSaid(kept.one, new Date(), kept.hour), went: wentIn(kept.one) } : null;
}

function Goal({ goal, done, first, onPress }: { goal: string; done: boolean; first: boolean; onPress?: () => void }) {
  const c = useTheme();
  return (
    <HoverPressable
      onPress={() => { haptic.select(); onPress?.(); }}
      disabled={!onPress}
      accessibilityRole="checkbox"
      accessibilityState={{ checked: done }}
      accessibilityLabel={goal}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: MIN_TAP, paddingVertical: space.s, borderTopWidth: first ? 0 : hairline, borderTopColor: c.border, opacity: pressed ? 0.6 : 1 })}
    >
      <Icon name={done ? 'checkmark.square.fill' : 'square'} size={22} color={done ? c.goodInk : c.textSecondary} />
      <Text style={{ ...type.body, color: c.text, flex: 1 }}>{goal}</Text>
      <Text style={{ ...type.footnote, fontWeight: '600', color: done ? c.goodInk : c.textSecondary }}>{done ? 'Done' : 'Not done'}</Text>
    </HoverPressable>
  );
}

/** The drawings made for this place: one said to look wrong is drawn anew the next time. */
function Drawings({ play }: { play: RolePlay }) {
  const c = useTheme();
  const { api } = useApp().reader;
  const [gone, setGone] = useState<Record<string, 'asking' | 'gone'>>({});
  const made = play.made.filter((name) => play.drawings[name]);
  if (!made.length || !api) return null;
  const wrong = async (name: string) => {
    setGone((g) => ({ ...g, [name]: 'asking' }));
    try {
      await api.situationDrawingWrong(name);
      setGone((g) => ({ ...g, [name]: 'gone' }));
    } catch (e) {
      setGone(({ [name]: _, ...g }) => g);
      Alert.alert("Couldn't remove this drawing", failureText(e, { next: 'Try again.' }));
    }
  };
  return (
    <View style={{ gap: space.s }}>
      <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>New drawings by Claude</Text>
      {made.map((name) => (
        <View key={name} style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: space.m }}>
          <View style={{ opacity: gone[name] === 'gone' ? 0.35 : 1 }}><SvgXml xml={drawingAlone(play.drawings[name]!)} width={52} height={52} /></View>
          <Text style={{ ...type.body, color: c.text, flexGrow: 1, flexShrink: 1, flexBasis: 90 }}>{named(name)}</Text>
          {gone[name] === 'gone' ? <Text style={{ ...type.footnote, color: c.textSecondary }}>It gets a new drawing next time.</Text> : <TextButton small label="Looks wrong" busy={gone[name] === 'asking'} accessibilityLabel={`The drawing of ${named(name)} looks wrong`} onPress={() => void wrong(name)} />}
        </View>
      ))}
    </View>
  );
}
