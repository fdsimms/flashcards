import React, { useEffect } from 'react';
import { View } from 'react-native';
import Reanimated, { Easing, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import type { Language, TalkConversation } from '../reader/api';
import { barWidths } from '../tools/unitTalk';
import { AnswerChoice } from './AnswerChoice';
import { Text } from './kit';
import { Status } from './tools/ToolScreen';
import { Reveal, useReduceMotion } from './motion';
import { PlayCircle } from './PlayCircle';
import type { SkillDrillState } from './SkillDrill';
import { SaidLine, TalkPlay } from './TalkParts';
import { PickFooter } from './tools/PracticeCard';
import type { useAnswerScroll } from './useAnswerScroll';
import { useGlossAhead } from './useSentenceGloss';
import type { SkillTalk } from './useSkillTalk';
import { radius, smooth, space, type, useTheme } from './theme';

/**
 * A Listening card in Review (src/tools/unitTalk.ts): a short conversation plays as the card comes up, its words hidden,
 * and a question about it is answered from the choices under the card. Then every line shows, with its English and a play
 * button of its own, the one with the answer marked, and the card is rated like any other.
 */
export function ListeningFace({ skill, talk, mark }: { skill: SkillDrillState; talk: SkillTalk; /** Scrolls the answer into view. */ mark: ReturnType<typeof useAnswerScroll>['mark'] }) {
  const c = useTheme();
  if (!skill.drill || talk.asked?.kind !== 'listening') return null;
  const { language } = skill.drill;
  const { people, lines, question, context, answer, line: answerLine, why } = talk.asked.talk;
  // Wide enough for the longer name, so the lines start level.
  const nameWidth = Math.min(72, Math.max(38, ...people.map((p) => p.name.length * 8 + 4)));
  const name = (i: number) => (
    <Text numberOfLines={1} style={{ ...type.footnote, fontWeight: '600', width: nameWidth, color: lines[i].speaker === lines[0].speaker ? c.onSpeakerB : c.textSecondary }}>{people[lines[i].speaker].name}</Text>
  );
  if (!skill.shown) {
    const widths = barWidths(lines);
    const play = talk.button('all');
    return (
      <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.xl }}>
        <PlayCircle {...play} accessibilityLabel={play.playing ? 'Pause' : 'Play the conversation'} />
        <View style={{ alignItems: 'center', gap: space.s }}>
          <Text style={{ ...type.heroLong, color: c.text, textAlign: 'center' }}>{question}</Text>
          <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{context}</Text>
          {talk.waitsForTap ? <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>Tap the play button to hear it.</Text> : null}
        </View>
        <View accessible accessibilityLabel={`${lines.length} lines, hidden until you answer`} style={{ alignSelf: 'stretch', gap: space.m }}>
          {lines.map((l, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
              {name(i)}
              <View style={{ flex: 1 }}><HiddenLine line={l} language={language} width={widths[i]} {...talk.bar(i)} /></View>
            </View>
          ))}
        </View>
      </View>
    );
  }
  const right = skill.picked === answer;
  return (
    <View style={{ alignSelf: 'stretch', gap: space.l }}>
      <Text style={{ ...type.reading, fontWeight: '700', color: c.text, textAlign: 'center' }}>{question}</Text>
      <View style={{ alignItems: 'center' }}><Status tone={right ? 'good' : 'bad'}>{right ? 'Right.' : `Incorrect. ${why}`}</Status></View>
      <View {...mark} style={{ height: 1, backgroundColor: c.textTertiary, opacity: 0.6 }} />
      <Reveal rise={6} style={{ gap: space.xs, marginHorizontal: -space.s }}>
        {lines.map((l, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s, padding: space.s, borderRadius: radius.m, ...smooth, backgroundColor: i === answerLine ? c.accentFill : undefined }}>
            <View style={{ paddingTop: space.xs }}>{name(i)}</View>
            <View accessibilityHint={i === answerLine ? 'The line with the answer' : undefined} style={{ flex: 1, gap: 2 }}>
              <SaidLine text={l.text} english={l.english} language={language} />
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{l.english}</Text>
            </View>
            <TalkPlay talk={talk} sound={`line-${i}`} label={`Play ${people[l.speaker].name}'s line`} />
          </View>
        ))}
      </Reveal>
    </View>
  );
}

/** A line not shown yet: a bar as long as the line is, which fills while it's said. */
function HiddenLine({ line, language, width, state, seconds }: { line: TalkConversation['lines'][number]; language: Language; width: number } & ReturnType<SkillTalk['bar']>) {
  const c = useTheme();
  // Its words to tap, asked for now so they're there when the line shows.
  useGlossAhead(language, line.text, line.english);
  const reduce = useReduceMotion();
  const filled = useSharedValue(state === 'waiting' ? 0 : 1);
  useEffect(() => {
    if (state !== 'playing' || reduce) { filled.value = state === 'waiting' ? 0 : 1; return; }
    filled.value = 0;
    filled.value = withTiming(1, { duration: seconds * 1000, easing: Easing.linear });
  }, [state, seconds, reduce, filled]);
  const fill = useAnimatedStyle(() => ({ width: `${filled.value * 100}%` }));
  return (
    <View style={{ width: `${width}%`, height: 12, borderRadius: radius.pill, backgroundColor: c.fill, overflow: 'hidden' }}>
      <Reanimated.View style={[{ height: '100%', borderRadius: radius.pill, backgroundColor: state === 'playing' ? c.accent : c.textTertiary }, fill]} />
    </View>
  );
}

/** Under the card: the choices, and a way out of guessing. The one tapped is only marked: the rating is the learner's. */
export function ListeningFooter({ talk }: { talk: SkillTalk }) {
  if (talk.asked?.kind !== 'listening') return null;
  return (
    <PickFooter answered={false} onNext={() => undefined} giveUp={{ label: "I don't know", onPress: () => talk.pick(-1) }}>
      {talk.asked.talk.choices.map((choice, i) => <AnswerChoice key={i} state="open" label={choice} onPress={() => talk.pick(i)} />)}
    </PickFooter>
  );
}
