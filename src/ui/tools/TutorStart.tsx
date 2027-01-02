import { useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import { loadLessonMarks } from '../../reader/lessonMarksStorage';
import { COUNT_WORDS, COUNTS } from '../../reader/picture/counted';
import { gameAbout, gameTitle } from '../../reader/picture/games';
import { lastLesson, type LessonMarks, type Page } from '../../reader/picture/lesson';
import { Group, NavRow, Section, Text } from '../kit';
import { space, type, useTheme } from '../theme';
import { CountSlips } from './CountSlips';
import { PadView } from './PadView';
import { GameRow } from './PictureStart';

/** Always the same page, so nothing about the lesson to come is given away. */
const SAMPLE: Page = { page: 'title' };
const SLIPS = COUNT_WORDS.map((word) => ({ word, under: COUNTS[word].short }));

/** A lesson's start screen: the tutor and the words it's about, and the one that needed help last time. */
export function TutorStart({ framed, onDrill }: { framed: StyleProp<ViewStyle>; /** Opens a drill's start screen instead. */ onDrill?: () => void }) {
  const c = useTheme();
  const [marks, setMarks] = useState<LessonMarks>({});
  useFocusEffect(useCallback(() => {
    let live = true;
    void loadLessonMarks().then((m) => { if (live) setMarks(m); });
    return () => { live = false; };
  }, []));
  const said = { ...type.body, color: c.textSecondary, textAlign: 'center', maxWidth: 340 } as const;
  const last = lastLesson(marks);
  return (
    <View style={{ gap: space.m, alignItems: 'center' }}>
      <View style={{ width: '100%', maxWidth: 300 }}><PadView page={SAMPLE} mood="talking" style={framed} /></View>
      <Text accessibilityRole="header" style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{gameTitle('lesson', 'th')}</Text>
      <CountSlips slips={SLIPS} />
      {last ? <Text style={said}>{last}</Text> : null}
      <Text style={said}>About 10 minutes</Text>
      {onDrill ? <View style={{ alignSelf: 'stretch' }}><Section title="Something else"><Group><NavRow first label={gameTitle('drill', 'th')} detail={gameAbout('drill', 'th')} onPress={onDrill} /></Group></Section></View> : null}
    </View>
  );
}

/** Its row in Situations' list. */
export function TutorRow({ onPress }: { onPress: () => void }) {
  return <GameRow title={gameTitle('lesson', 'th')} about={gameAbout('lesson', 'th')} onPress={onPress} picture={(style) => <PadView page={SAMPLE} mood="talking" style={style} />} />;
}
