import React, { useEffect, useRef, useState, type RefObject } from 'react';
import { QUIET_ICON, QUIET_PLAY_LABEL, useQuietPlay } from './quietPlay';
import { View, type ScrollViewInstance, type TextInputInstance } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { MarkCorrect } from './MarkCorrect';
import { drillAnswer, orderNextLabel, orderReadings, orderResults, orderWords } from '../tools/skills';
import { voiced } from '../tools/phrase';
import { romanLanguage } from '../core/script';
import { haptic } from './haptics';
import { Button, Icon, Tappable, Text } from './kit';
import { SpentBox } from './useKeyboardHold';
import { radius, smooth, space, type, useTheme } from './theme';
import { FOOTER_BUTTON_HEIGHT } from './ReviewFooter';
import { DrillAnswerRow } from './DrillAnswerRow';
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
  const quiet = useQuietPlay();
  return (
    <Tappable onPress={quiet ?? (() => { haptic.select(); onPress(); })} accessibilityRole="button" accessibilityLabel={quiet ? QUIET_PLAY_LABEL : label} scaleTo={0.95} style={{ width: size, height: size, borderRadius: radius.pill, backgroundColor: quiet ? c.fill : c.accent, alignItems: 'center', justifyContent: 'center' }}>
      <Icon name={quiet ? QUIET_ICON : 'speaker.wave.2.fill'} size={size / 2.5} color={quiet ? c.textSecondary : c.onAccent} />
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
    if (answer) say(voiced(answer.everyday), LANGUAGES[drill.language].speech);
  };
  if (!skill.shown) {
    return (
      <View style={{ alignItems: 'center', gap: space.l }}>
        <PlayButton label="Play the number" size={88} onPress={play} />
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
      {skill.typed && skill.typed.verdict !== 'right' ? <MarkCorrect marked={marked} onMark={skill.markCorrect} /> : null}
      <PlayButton label="Play the number again" size={44} onPress={play} />
    </View>
  );
}

/** A heard number's footer: the digits typed and checked, then Next (See how you did on the last question). The number plays as the question comes up, unless the preset keeps audio from playing on its own. */
export function HeardFooter({ skill, onFinished, say }: { skill: SkillDrillState; onFinished: () => void; say: Say }) {
  const [text, setText] = useState('');
  const input = useRef<TextInputInstance>(null);
  const { drill, question } = skill;
  // A new question starts with an empty field, and plays its number.
  useEffect(() => {
    setText('');
    input.current?.focus();
    if (question?.kind !== 'heard' || !drill) return;
    const answer = drillAnswer(question, drill.language);
    if (answer) say(voiced(answer.everyday), LANGUAGES[drill.language].speech);
  }, [question]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!drill || question?.kind !== 'heard') return null;
  const check = () => {
    if (!text.trim()) return;
    skill.check(text);
  };
  const last = skill.results.length + 1 >= skill.total;
  const next = () => {
    haptic.select();
    setText('');
    // Marked correct counts in the score too.
    if (skill.mark(skill.checked ?? true)) onFinished();
  };
  // After the last answer the box is out of sight, not gone: Review hands the keyboard on from it.
  const ended = skill.shown && last;
  const typed = skill.shown ? skill.typed : undefined;
  return (
    <View>
    <SpentBox spent={ended}>
    <DrillAnswerRow
      input={input}
      label="The number you heard"
      placeholder="Type the digits"
      value={typed?.given ?? text}
      onChangeText={setText}
      verdict={!typed ? undefined : typed.counted || typed.verdict === 'right' ? 'good' : 'bad'}
      keyboardType="number-pad"
      onSubmit={skill.shown ? next : check}
      // The number pad has no return key, so the button is always there.
      button={skill.shown ? { label: 'Next', onPress: next } : { label: 'Check', onPress: check, disabled: !text.trim() }}
    />
    </SpentBox>
    {ended ? <View style={{ flexDirection: 'row' }}><Button label="See how you did" style={{ flex: 1 }} onPress={next} /></View> : null}
    </View>
  );
}

/**
 * A months or weekdays card: a numbered place for each name, filled one at a time as the learner says it (OrderFooter's
 * button). A shown name is tapped to mark it missed. The card scrolls to keep the next place in view, on a small phone
 * or with larger text.
 */
export function OrderNames({ skill, say, scroll }: { skill: SkillDrillState; say: Say; scroll: RefObject<ScrollViewInstance | null> }) {
  const c = useTheme();
  const romanShown = useRomanShown();
  const { drill, question, named, slipped } = skill;
  // Where this and its list start, and each row in the list.
  const top = useRef(0);
  const list = useRef(0);
  const rows = useRef<number[]>([]);
  useEffect(() => {
    const y = rows.current[named];
    if (named && y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, top.current + list.current + y - 240), animated: true });
  }, [named, scroll]);
  if (question?.kind !== 'order' || !drill) return null;
  const speech = LANGUAGES[drill.language].speech;
  const names = orderWords(question.list, drill.language);
  const readings = orderReadings(question.list, drill.language);
  const reading = (i: number) => (romanShown ? readings[i] : undefined);
  const done = named >= names.length;
  const right = orderResults(names.length, slipped).filter(Boolean).length;
  const what = question.list === 'months' ? 'month' : 'day';
  return (
    <View onLayout={(e) => { top.current = e.nativeEvent.layout.y; }} style={{ alignSelf: 'stretch', gap: space.s }}>
      {done ? <Status tone={right === names.length ? 'good' : 'bad'}>{right === names.length ? `All ${names.length} right.` : `${right} of ${names.length} right.`}</Status> : null}
      <View onLayout={(e) => { list.current = e.nativeEvent.layout.y; }}>
        {names.map((name, i) => {
          const shown = i < named;
          const missed = slipped.includes(i);
          return (
            <Tappable
              key={name}
              onLayout={(e) => { rows.current[i] = e.nativeEvent.layout.y; }}
              disabled={!shown}
              onPress={() => { haptic.select(); skill.toggleMissed(i); }}
              accessibilityRole="button"
              accessibilityState={{ disabled: !shown, selected: missed }}
              accessibilityLabel={shown ? `${i + 1}, ${name}${missed ? ', missed' : ''}` : `${i + 1}, not shown yet`}
              scaleTo={0.98}
              restOpacity={1}
              style={{ flexDirection: 'row', alignItems: 'center', gap: space.m, minHeight: 36, paddingVertical: space.xs, paddingHorizontal: space.m, borderRadius: radius.m, ...smooth, backgroundColor: missed ? c.dangerFill : i === named ? c.fill : 'transparent' }}
            >
              <Text style={{ ...type.footnote, color: c.textDim, width: 20, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
              {shown ? (
                <>
                  <Text accessibilityLanguage={speech} style={{ ...type.headline, color: missed ? c.danger : c.text, flexShrink: 1 }}>{name}</Text>
                  <Text accessibilityLanguage={!missed && reading(i) ? romanLanguage(reading(i)!, speech) : undefined} style={{ ...type.footnote, color: missed ? c.danger : c.textSecondary, flex: 1, textAlign: 'right' }}>{missed ? 'Missed' : reading(i) ?? ''}</Text>
                </>
              ) : (
                <View style={{ width: 90, height: space.s, borderRadius: radius.pill, backgroundColor: i === named ? c.border : c.fill }} />
              )}
            </Tappable>
          );
        })}
      </View>
      {named ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{done ? `Tap a ${what} to change its mark.` : 'Got one wrong? Tap it.'}</Text> : null}
      {named && readings.some(Boolean) ? <RomanizationButton /> : null}
      {done ? <View style={{ alignSelf: 'center' }}><PlayButton label="Play the list" size={44} onPress={() => say(names.join(', '), speech)} /></View> : null}
    </View>
  );
}

/** A months or weekdays card's footer: the one button that shows the next name, and says it. */
export function OrderFooter({ skill, say }: { skill: SkillDrillState; say: Say }) {
  const { drill, question, named } = skill;
  if (question?.kind !== 'order' || !drill || skill.shown) return null;
  const name = orderWords(question.list, drill.language)[named];
  return (
    <Button
      label={orderNextLabel(question.list, drill.language, named)}
      style={{ minHeight: FOOTER_BUTTON_HEIGHT }}
      onPress={() => {
        haptic.select();
        skill.nameNext();
        if (name) say(name, LANGUAGES[drill.language].speech);
      }}
    />
  );
}
