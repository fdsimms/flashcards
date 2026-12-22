import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { MarkCorrect } from './MarkCorrect';
import { drillAnswer, orderReadings, orderWords } from '../tools/skills';
import { romanLanguage } from '../core/script';
import { haptic } from './haptics';
import { Button, Field, Icon, Tappable, Text } from './kit';
import { radius, space, type, useTheme } from './theme';
import { Status } from './tools/ToolScreen';
import { RomanizationButton, useRomanShown } from './Romanization';
import type { SkillDrillState } from './SkillDrill';

/**
 * The two skill-card questions that aren't shown and said: a number that is played and typed as digits
 * (`heard`, the Hearing numbers card), and a list said in order from memory (`order`, Months and Weekdays).
 * Neither rates anything: the learner taps the rating, as on every skill card.
 */

type Say = (text: string, speech: string) => void;

/** The play button: a round accent button, as the Listen modes of the Practice tools have. */
function PlayButton({ label, size, onPress }: { label: string; size: number; onPress: () => void }) {
  const c = useTheme();
  return (
    <Tappable onPress={() => { haptic.select(); onPress(); }} accessibilityRole="button" accessibilityLabel={label} scaleTo={0.95} style={{ width: size, height: size, borderRadius: radius.pill, backgroundColor: c.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name="speaker.wave.2.fill" size={size / 2.5} color={c.onAccent} />
    </Tappable>
  );
}

/**
 * A heard number's face: the play button and what to do while it is unanswered, then, once the digits are checked,
 * whether they were right and the number. Its words are the answer below (`drillAnswer`).
 */
export function HeardFace({ skill, say }: { skill: SkillDrillState; say: Say }) {
  const c = useTheme();
  const { drill, question } = skill;
  if (question?.kind !== 'heard' || !drill) return null;
  const play = () => {
    const answer = drillAnswer(question, drill.language);
    if (answer) say(answer.everyday.text, LANGUAGES[drill.language].speech);
  };
  if (!skill.shown) {
    return (
      <View style={{ alignItems: 'center', gap: space.l }}>
        <PlayButton label="Play the number again" size={88} onPress={play} />
        <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>Listen, then type the number you heard.</Text>
      </View>
    );
  }
  const marked = !!skill.typed?.counted;
  const right = skill.typed?.verdict === 'right' || marked;
  return (
    <View style={{ alignItems: 'center', gap: space.s }}>
      <Status tone={right ? 'good' : 'bad'}>{marked ? 'Marked correct.' : right ? 'Right.' : 'Not quite.'}</Status>
      <Text selectable maxFontSizeMultiplier={1.5} style={{ ...type.largeTitle, fontSize: 44, color: c.text, fontVariant: ['tabular-nums'], textAlign: 'center' }}>{question.n}</Text>
      {right || !skill.typed ? null : <Text style={{ ...type.subhead, color: c.textSecondary, textAlign: 'center' }}>{`You typed ${skill.typed.given}.`}</Text>}
      {skill.typed && skill.typed.verdict !== 'right' ? <MarkCorrect saysMarked={false} marked={marked} onMark={skill.markCorrect} /> : null}
      <PlayButton label="Play the number again" size={44} onPress={play} />
    </View>
  );
}

/** A heard number's footer: the digits typed and checked, then Next (See how you did on the last question). The number plays as the question comes up. */
export function HeardFooter({ skill, onFinished, say }: { skill: SkillDrillState; onFinished: () => void; say: Say }) {
  const [text, setText] = useState('');
  const { drill, question } = skill;
  // A new question starts with an empty field, and plays its number.
  useEffect(() => {
    setText('');
    if (question?.kind !== 'heard' || !drill) return;
    const answer = drillAnswer(question, drill.language);
    if (answer) say(answer.everyday.text, LANGUAGES[drill.language].speech);
  }, [question]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!drill || question?.kind !== 'heard') return null;
  const check = () => {
    if (!text.trim()) return;
    skill.check(text);
  };
  if (!skill.shown) {
    return (
      <View style={{ gap: space.s }}>
        <Field
          key={`${question.n}`}
          label="The number you heard"
          placeholder="Type the digits"
          value={text}
          onChangeText={setText}
          onSubmitEditing={check}
          keyboardType="number-pad"
          autoFocus
          returnKeyType="done"
          submitBehavior="submit"
        />
        <View style={{ flexDirection: 'row', gap: space.s }}>
          <Button label="Check" style={{ flex: 1 }} disabled={!text.trim()} onPress={check} />
        </View>
      </View>
    );
  }
  const last = skill.results.length + 1 >= skill.total;
  return (
    <View style={{ flexDirection: 'row', gap: space.s }}>
      <Button
        label={last ? 'See how you did' : 'Next'}
        style={{ flex: 1 }}
        onPress={() => {
          haptic.select();
          if (skill.mark(skill.typed?.verdict !== 'wrong')) onFinished();
        }}
      />
    </View>
  );
}

/** A months or weekdays card's answer: the names in order, one to a line, with the sound of the whole list. */
export function OrderAnswer({ skill, say }: { skill: SkillDrillState; say: Say }) {
  const c = useTheme();
  const romanShown = useRomanShown();
  const { drill, question } = skill;
  if (question?.kind !== 'order' || !drill) return null;
  const speech = LANGUAGES[drill.language].speech;
  const names = orderWords(question.list, drill.language);
  const readings = orderReadings(question.list, drill.language);
  return (
    <View style={{ alignSelf: 'stretch', alignItems: 'center', gap: space.m }}>
      <View style={{ gap: space.xs }}>
        {names.map((name, i) => (
          <View key={name} style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m }}>
            <Text style={{ ...type.footnote, color: c.textDim, width: 20, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
            <View>
              <Text selectable accessibilityLanguage={speech} style={{ ...type.title, color: c.text }}>{name}</Text>
              {readings[i] && romanShown ? <Text selectable accessibilityLanguage={romanLanguage(readings[i], speech)} style={{ ...type.footnote, color: c.textSecondary }}>{readings[i]}</Text> : null}
            </View>
          </View>
        ))}
      </View>
      {readings.some(Boolean) ? <RomanizationButton /> : null}
      <PlayButton label="Play the list" size={44} onPress={() => say(names.join(', '), speech)} />
    </View>
  );
}
