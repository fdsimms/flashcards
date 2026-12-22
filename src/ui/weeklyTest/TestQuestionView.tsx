import React, { useState } from 'react';
import { View } from 'react-native';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { answeredRight, type TestQuestion } from '../../tools/weeklyTest';
import { haptic } from '../haptics';
import { HoverPressable } from '../hover';
import { answerLook, Button, Card, Icon, Tappable, Text, TextInput } from '../kit';
import { space, type, useTheme } from '../theme';

/**
 * One question of a weekly test: picked from its choices or typed, then the answer shown with why. Its English is shown from
 * the start, except for a sentence to type as heard.
 * `onAnswer` is told once, when it's answered; `onNext` moves on. `onOpenPoint`, where given, opens the grammar point
 * a missed question was about.
 */
export function TestQuestionView({ q, language, onAnswer, onNext, onPlay, onOpenPoint, last }: {
  q: TestQuestion;
  language: Language;
  onAnswer: (given: string, right: boolean) => void;
  onNext: () => void;
  onPlay?: (text: string) => void;
  onOpenPoint?: (id: string) => void;
  last: boolean;
}) {
  const c = useTheme();
  const [typed, setTyped] = useState('');
  const [given, setGiven] = useState<string>();
  const answered = given !== undefined;
  const right = answered && answeredRight(q, given);

  const answer = (value: string) => {
    if (answered || !value.trim()) return;
    const ok = answeredRight(q, value);
    if (ok) haptic.right(); else haptic.wrong();
    setGiven(value);
    onAnswer(value, ok);
  };

  const gap = q.before !== undefined || q.after !== undefined;
  const filled = answered && gap ? `${q.before ?? ''}${q.answer}${q.after ?? ''}` : undefined;
  // Shown with the question, since it says which word is asked for (a Thai sentence often reads right with more than
  // one). A sentence to type as heard shows it only once answered.
  const english = q.english ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{q.english}</Text> : null;
  const point = q.topic.key.startsWith('grammar:') ? q.topic.key.slice('grammar:'.length) : undefined;

  return (
    <View style={{ gap: space.l }}>
      <Text style={{ ...type.subhead, color: c.textSecondary }}>{q.ask}</Text>
      {q.title || q.context?.length ? (
        <Card style={{ gap: space.s }}>
          {q.title ? <Text style={{ ...type.headline, color: c.text }}>{q.title}</Text> : null}
          {q.context?.map((line, i) => <Text key={i} style={{ ...type.body, color: c.textSecondary }}>{line}</Text>)}
        </Card>
      ) : null}
      {gap ? (
        <Text style={{ ...type.headline, color: c.text }}>{filled ?? `${q.before ?? ''}______${q.after ?? ''}`}</Text>
      ) : null}
      {q.lines?.map((line, i) => <Text key={i} style={{ ...(i === 0 ? type.headline : type.body), color: i === 0 ? c.text : c.textSecondary }}>{line}</Text>)}
      {q.speak && onPlay ? (
        <Button label="Play it again" variant="secondary" icon="speaker.wave.2" onPress={() => onPlay(q.speak!)} />
      ) : null}
      {q.speak ? null : english}

      {q.choices ? (
        <View style={{ gap: space.s }}>
          {q.choices.map((choice) => {
            const state = !answered ? 'open' : choice === q.answer ? 'right' : choice === given ? 'wrong' : 'open';
            return (
              <HoverPressable
                key={choice}
                hover="lift"
                disabled={answered}
                onPress={() => answer(choice)}
                accessibilityRole="button"
                accessibilityState={{ disabled: answered, selected: choice === given }}
                style={{ ...answerLook(c, state), paddingVertical: space.m, paddingHorizontal: space.l }}
              >
                <Text style={{ ...type.body, color: c.text }}>{choice}</Text>
              </HoverPressable>
            );
          })}
        </View>
      ) : (
        <View style={{ gap: space.s }}>
          <TextInput
            value={answered ? given : typed}
            onChangeText={setTyped}
            editable={!answered}
            keyboardLanguage={LANGUAGES[language].speech}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => answer(typed)}
            placeholder={q.forms ? 'The form' : 'The sentence'}
            accessibilityLabel="Your answer"
            style={{ ...type.body, color: c.text, ...answerLook(c, !answered ? 'open' : right ? 'right' : 'wrong'), paddingVertical: space.m, paddingHorizontal: space.l }}
          />
          {answered ? null : <Button label="Check" disabled={!typed.trim()} onPress={() => answer(typed)} />}
        </View>
      )}

      {answered ? (
        <View style={{ gap: space.s }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
            <Icon name={right ? 'checkmark.circle.fill' : 'xmark.circle.fill'} size={18} color={right ? c.goodInk : c.danger} />
            <Text style={{ ...type.headline, color: right ? c.goodInk : c.danger }}>{right ? 'Right' : 'Not quite'}</Text>
          </View>
          {right || q.choices ? null : <Text style={{ ...type.body, color: c.text }}>{`Answer: ${q.answer}`}</Text>}
          {q.speak ? english : null}
          {q.reason ? <Text style={{ ...type.subhead, color: c.textSecondary }}>{q.reason}</Text> : null}
          {!right && point && onOpenPoint ? (
            <Tappable onPress={() => onOpenPoint(point)} accessibilityRole="link" style={{ alignSelf: 'flex-start', paddingVertical: space.xs }}>
              <Text style={{ ...type.subhead, color: c.accentInk, fontWeight: '600' }}>{`Open ${q.topic.label}`}</Text>
            </Tappable>
          ) : null}
          <Button label={last ? 'See results' : 'Next'} onPress={onNext} />
        </View>
      ) : null}
    </View>
  );
}
