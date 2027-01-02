import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { useColorScheme, View } from 'react-native';
import type { Language } from '../../reader/api';
import { gameAbout, gameTitle } from '../../reader/picture/games';
import { TUTOR } from '../../reader/picture/lesson';
import { makePlay, type RolePlay } from '../../reader/picture/play';
import { dueSaid, playsIn, WENT, wentIn, type PlayDone } from '../../reader/picture/playRecord';
import { SAMPLE_DRAWINGS, SAMPLE_STAGE } from '../../reader/picture/stage';
import { loadPlays } from '../../reader/playRecordStorage';
import type { SceneChoice } from '../../reader/sceneHistory';
import { prefs } from '../../reader/storage';
import { haptic } from '../haptics';
import { CheckRow, Group, Section, Text, TextButton, TextInput } from '../kit';
import { hairline, MIN_TAP, radius, smooth, space, type, usePaper } from '../theme';
import { GameRow } from './PictureStart';
import type { Api } from './SituationsTalk';
import { StageView } from './StageView';

/** Somewhere to go that's always offered, since the lesson is about what's sold there. */
const FRUIT_STALL = 'Buying fruit at a market stall';
/** "today", "in 9 days", "Friday". */
const again = (due: string): string => due.replace(/^(Today|Tomorrow|In) ?/, (w) => w.toLowerCase());
/** How many ideas show before the rest are asked for. */
const FIRST = 5;

/** Its row in Situations' list, with a place that's nowhere in particular. */
export function PlayRow({ onPress }: { onPress: () => void }) {
  return <GameRow title={gameTitle('play', 'th')} about={gameAbout('play', 'th')} onPress={onPress} picture={(style) => <StageView stage={SAMPLE_STAGE} drawings={SAMPLE_DRAWINGS} style={style} />} />;
}

/** What the start buttons say while it's written, and when it can't be (PictureStartButtons). */
export const PLAY_WRITING = { writing: 'Writing who you meet there and what there is to do.', failed: "Couldn't make this place." };

/** Has Claude write the place for what was asked for. */
export async function newPlay(api: Api, language: Language, place: string): Promise<RolePlay> {
  const play = makePlay(place.trim(), await api.situationPlace(language, place.trim(), prefs().situationsAzure));
  if (!play) throw new Error('the place came back without everything it needs');
  return play;
}

/**
 * A role-play's start screen: where to go, typed or picked from the places been to before, the one worth doing again soonest first
 * (src/reader/picture/playRecord.ts), and from Situations' scenes. A row only fills in the field, so what's picked can be changed.
 */
export function PlayStart({ language, place, onPlace, scenes, now, dayStartsAtHour }: { language: Language; place: string; onPlace: (place: string) => void; scenes: readonly SceneChoice[] | null; now: Date; dayStartsAtHour: number }) {
  const c = usePaper();
  const dark = useColorScheme() === 'dark';
  const [been, setBeen] = useState<PlayDone[]>([]);
  const [all, setAll] = useState(false);
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadPlays().then((p) => { if (live) setBeen(playsIn(p, language)); });
    return () => { live = false; };
  }, [language]));
  const went = new Set(been.map((p) => p.place.toLowerCase())), ideas = [FRUIT_STALL, ...(scenes ?? []).map((s) => s.name)].filter((s) => !went.has(s.toLowerCase()));
  const shown = all ? ideas : ideas.slice(0, FIRST), pick = (to: string) => { haptic.select(); onPlace(to); }, is = (s: string) => s === place.trim();
  return (
    <View style={{ gap: space.l, width: '100%', alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 220 }}><StageView stage={SAMPLE_STAGE} drawings={SAMPLE_DRAWINGS} style={{ borderWidth: hairline, borderColor: c.border, borderRadius: radius.m, ...smooth }} /></View>
      <View style={{ gap: space.s, alignItems: 'center' }}>
        <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{gameTitle('play', language)}</Text>
        <Text style={{ ...type.body, color: c.textSecondary, textAlign: 'center', maxWidth: 340 }}>{`${TUTOR.name} plays someone there, and you get three things done. Then you go over what you said.`}</Text>
      </View>
      <TextInput
        value={place}
        onChangeText={onPlace}
        placeholder="In English, e.g. renting a scooter"
        accessibilityLabel="Where to go, in English"
        placeholderTextColor={c.textTertiary}
        selectionColor={c.accent}
        keyboardAppearance={dark ? 'dark' : 'light'}
        maxLength={200}
        returnKeyType="done"
        style={{
          ...type.body, color: c.text, backgroundColor: c.surface, ...smooth, borderRadius: radius.m, alignSelf: 'stretch',
          borderWidth: hairline, borderColor: c.border, paddingHorizontal: space.m, paddingVertical: space.s, minHeight: MIN_TAP,
        }}
      />
      <View style={{ gap: space.l, alignSelf: 'stretch' }}>
        {been.length ? (
          <Section title="Places you've been">
            <Group>{been.slice(0, FIRST).map((p, i) => <CheckRow key={p.place} first={!i} label={p.place} hint={`${WENT[wentIn(p)]}\nAgain ${again(dueSaid(p, now, dayStartsAtHour))}`} selected={is(p.place)} onPress={() => pick(p.place)} />)}</Group>
          </Section>
        ) : null}
        <Section title="Ideas">
          <Group>{shown.map((s, i) => <CheckRow key={s} first={!i} label={s} selected={is(s)} onPress={() => pick(s)} />)}</Group>
          {ideas.length > FIRST ? <TextButton label={all ? 'Show fewer' : `Show all ${ideas.length}`} onPress={() => { haptic.tap(); setAll(!all); }} style={{ alignSelf: 'flex-start', marginTop: space.s }} /> : null}
        </Section>
      </View>
    </View>
  );
}
