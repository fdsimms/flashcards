import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { ReaderText } from '../../reader/api';
import { barWidths, knownShare, type EarQuestion, type EarResult } from '../../reader/byEar';
import type { CheckPicks } from '../../reader/check';
import { haptic } from '../haptics';
import { answerLook, Button, Card, Help, Icon, Tappable, Text, TextButton } from '../kit';
import { Reveal } from '../motion';
import { MIN_TAP, radius, readable, smooth, space, type, useTheme } from '../theme';
import { LinePlay } from './ReaderParts';
import { Speaker, speakerSize } from './ReadSpeaker';

/**
 * The reader on an easy text to listen to (reader/byEar.ts), in place of its lines until its words show:
 * what to do, or once every line has played the text's questions, and the lines as bars, each filled in as
 * it plays. A line can be played again at any time, the questions' included. Nothing here grades a card.
 */
export function ReaderByEar({ text, questions, heard, needed, playing, onPlayLine, onShow, onAnswered }: {
  text: ReaderText;
  /** What's asked, once every line has been heard; null before. */
  questions: EarQuestion[] | null;
  /** How many times each line, by position, has played to its end, of the `needed` times. */
  heard: ReadonlyMap<number, number>;
  needed: 0 | 1 | 2;
  /** The line playing now. */
  playing: number | null;
  onPlayLine: (line: number) => void;
  onShow: () => void;
  onAnswered: (picks: CheckPicks) => void;
}) {
  const c = useTheme();
  const widths = barWidths(text.lines);
  return (
    <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: space.l }}>
      <View style={{ gap: space.xs }}>
        {/* In English while the words are hidden: its own title can hold one of them. */}
        <Text style={{ ...type.title, color: c.text }}>{text.title_english || text.title}</Text>
        <Text style={{ ...type.footnote, color: c.textSecondary }}>{knownShare(text.coverage)}</Text>
      </View>
      {questions ? <EarQuestions questions={questions} onAnswered={onAnswered} /> : (
        <Card style={{ gap: space.m }}>
          <View style={{ flexDirection: 'row', gap: space.m }}>
            <Icon name="ear" size={22} color={c.accentInk} />
            <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{`Listen first. The words show once every line has played ${needed === 2 ? 'twice' : 'through'}.`}</Text>
          </View>
          <TextButton label="Show the text now" icon="eye" onPress={onShow} />
        </Card>
      )}
      <View style={{ gap: space.xs }}>
        {text.lines.map((line, i) => (
          <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            {line.speaker === 'N' ? null : <Speaker text={text} who={line.speaker} size={speakerSize(text, line.speaker, true)} />}
            <View style={{ flex: 1 }}>
              <View
                accessible
                accessibilityLabel={`${(line.speaker !== 'N' && text.roles[line.speaker]) || `Line ${i + 1}`}, words hidden`}
                style={{ width: `${widths[i] * 100}%`, height: 12, borderRadius: radius.pill, ...smooth, backgroundColor: playing === i ? c.accent : (heard.get(i) ?? 0) >= Math.max(1, needed) ? c.controlEdge : c.fill }}
              />
            </View>
            {line.audio ? (
              <LinePlay playing={playing === i} accessibilityLabel={playing === i ? `Pause line ${i + 1}` : `Play line ${i + 1}`} onPress={() => onPlayLine(i)} />
            ) : null}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

/** The text's questions, one at a time, each marked as it's answered; what it was in the text waits until the words show. */
function EarQuestions({ questions, onAnswered }: { questions: EarQuestion[]; onAnswered: (picks: CheckPicks) => void }) {
  const c = useTheme();
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<CheckPicks>({});
  const q = questions[at];
  const answered = q.key in picks;
  const last = at + 1 >= questions.length;
  const choose = (pick: number | null) => {
    if (answered) return;
    if (pick === q.answer) haptic.right();
    else haptic.wrong();
    setPicks((prev) => ({ ...prev, [q.key]: pick }));
  };
  return (
    <Reveal key={q.key} rise={10}>
      <Card style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
          <Text style={{ ...type.overline, color: c.accentInk }}>By ear</Text>
          {questions.length > 1 ? <Text style={{ ...type.footnote, color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`Question ${at + 1} of ${questions.length}`}</Text> : null}
        </View>
        <Text accessibilityRole="header" style={{ ...type.headline, color: c.text }}>{q.english}</Text>
        <View accessibilityRole="radiogroup" style={{ gap: space.s }}>
          {q.choices.map((choice, i) => {
            const right = answered && i === q.answer;
            const wrongPick = answered && picks[q.key] === i && i !== q.answer;
            return (
              <Tappable
                key={i}
                onPress={() => choose(i)}
                disabled={answered}
                accessibilityRole="radio"
                accessibilityState={{ selected: picks[q.key] === i, disabled: answered }}
                accessibilityLabel={`${choice.english}${right ? '. Right answer' : wrongPick ? '. Your answer' : ''}`}
                scaleTo={0.98}
                style={{
                  minHeight: MIN_TAP, justifyContent: 'center', gap: space.xs, paddingHorizontal: space.l, paddingVertical: space.m,
                  ...answerLook(c, right ? 'right' : wrongPick ? 'wrong' : 'open'),
                  opacity: answered && !right && !wrongPick ? 0.5 : 1,
                }}
              >
                <Text style={{ ...type.body, color: c.text, fontWeight: right ? '600' : '400' }}>{choice.english}</Text>
                {wrongPick ? <Text style={{ ...type.caption, color: c.textSecondary }}>Your answer</Text> : null}
              </Tappable>
            );
          })}
        </View>
        {answered
          ? <Button label={last ? 'Show the text' : 'Next'} onPress={() => (last ? onAnswered(picks) : setAt(at + 1))} />
          : <Button variant="tinted" label="I don't know" onPress={() => choose(null)} />}
        <Help>These are the text's own questions, asked before you see the words.</Help>
      </Card>
    </Reveal>
  );
}

/** How it went by ear, above the words once they show, with each one missed and the line that says it. */
export function ReaderEarResult({ result, playing, onPlayLine }: { result: EarResult; playing: number | null; onPlayLine: (line: number) => void }) {
  const c = useTheme();
  const all = result.missed.length === 0;
  return (
    <Reveal>
      <Card style={{ gap: space.m }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
          <Icon name={all ? 'checkmark' : 'ear'} size={18} color={all ? c.goodInk : c.accentInk} weight="semibold" />
          <Text accessibilityRole="header" style={{ ...type.headline, color: all ? c.goodInk : c.text, flex: 1 }}>{result.headline}</Text>
        </View>
        {result.missed.map((m) => (
          <View key={m.key} style={{ flexDirection: 'row', alignItems: 'center', gap: space.m }}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={{ ...type.subhead, color: c.textSecondary }}>{m.question}</Text>
              <Text style={{ ...type.body, color: c.text }}>{m.answer}</Text>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{`Listen for it in line ${m.line + 1}.`}</Text>
            </View>
            <LinePlay playing={playing === m.line} accessibilityLabel={playing === m.line ? `Pause line ${m.line + 1}` : `Play line ${m.line + 1}`} onPress={() => onPlayLine(m.line)} />
          </View>
        ))}
      </Card>
    </Reveal>
  );
}
