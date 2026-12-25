import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';
import type { ReaderText } from '../../reader/api';
import { barWidths, knownShare, type EarQuestion, type EarResult } from '../../reader/byEar';
import type { CheckPicks } from '../../reader/check';
import { OPENING_LINES, showsAnswerLine } from '../../reader/unitText';
import { haptic } from '../haptics';
import { AnswerChoice, answerStateOf } from '../AnswerChoice';
import { Help, Icon, Text, TextButton } from '../kit';
import { Reveal } from '../motion';
import { hairline, radius, readable, smooth, space, type, useTheme } from '../theme';
import { PickFooter } from '../tools/PracticeCard';
import { Evidence } from './ReaderCheck';
import { LinePlay } from './ReaderParts';
import { Speaker, speakerSize } from './ReadSpeaker';
import type { ReadTextStyle } from './ReadWord';

/**
 * The reader on a text that's heard first, in place of its lines until its words show: an easy text to listen to
 * (reader/byEar.ts), or one written for a course unit (`unit`, reader/unitText.ts), only the opening of which is hidden.
 * What to do, or once every line has played the questions, and the lines as bars, each filled in as it plays. A line can be
 * played again at any time, while a question is up included. Nothing here grades a card.
 * It lies on the reader's page (ReaderPage), so nothing on it has a box of its own.
 */
export function ReaderByEar({ text, lines, unit, textStyle, questions, heard, needed, playing, onPlayLine, onShow, onAnswered }: {
  text: ReaderText;
  /** The lines heard before the words show (`linesToHear`): its first ones. */
  lines: ReaderText['lines'];
  unit: boolean;
  textStyle: ReadTextStyle;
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
  const widths = barWidths(lines);
  const showOnce = lines.length < text.lines.length
    ? `The first ${OPENING_LINES} lines show once they've played${needed === 2 ? ' twice' : ''}.`
    : `The words show once every line has played ${needed === 2 ? 'twice' : 'through'}.`;
  return (
    <ScrollView contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.xl, paddingBottom: space.xl, gap: space.l }}>
      <View style={{ gap: space.xs }}>
        {/* In English while the words are hidden: its own title can hold one of them. */}
        <Text accessibilityRole="header" style={{ ...type.cardBack, fontWeight: '700', color: c.text }}>{text.title_english || text.title}</Text>
        <Text style={{ ...type.subhead, color: c.textSecondary }}>{!unit ? knownShare(text.coverage) : text.episode ? `Episode ${text.episode}` : text.topic}</Text>
      </View>
      {questions ? <EarQuestions text={text} unit={unit} textStyle={textStyle} questions={questions} onPlayLine={onPlayLine} onAnswered={onAnswered} /> : (
        <View style={{ gap: space.m, alignItems: 'flex-start' }}>
          <View style={{ flexDirection: 'row', gap: space.m }}>
            <Icon name="ear" size={22} color={c.text} />
            <Text style={{ ...type.subhead, color: c.text, flex: 1 }}>{`Listen first. ${showOnce}`}</Text>
          </View>
          <TextButton label="Show the text now" icon="eye" onPress={onShow} />
        </View>
      )}
      <View style={{ gap: space.xs }}>
        {lines.map((line, i) => (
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

/**
 * The questions, one at a time, each marked as it's answered. On a unit's opening the line that answers it shows then too,
 * unless a question on the same line is still to come; in an easy text what it was waits until the words show.
 */
function EarQuestions({ text, unit, textStyle, questions, onPlayLine, onAnswered }: { text: ReaderText; unit: boolean; textStyle: ReadTextStyle; questions: EarQuestion[]; onPlayLine: (line: number) => void; onAnswered: (picks: CheckPicks) => void }) {
  const c = useTheme();
  const [at, setAt] = useState(0);
  const [picks, setPicks] = useState<CheckPicks>({});
  const q = questions[at];
  const answered = q.key in picks;
  const last = at + 1 >= questions.length;
  const line = text.lines[q.line];
  const choose = (pick: number | null) => {
    if (answered) return;
    if (pick === q.answer) haptic.right();
    else haptic.wrong();
    setPicks((prev) => ({ ...prev, [q.key]: pick }));
  };
  return (
    <Reveal key={q.key} rise={10} style={{ gap: space.m, paddingBottom: space.l, borderBottomWidth: hairline, borderBottomColor: c.border }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: space.m }}>
        <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary }}>By ear</Text>
        {questions.length > 1 ? <Text style={{ ...type.subhead, fontWeight: '600', color: c.textSecondary, fontVariant: ['tabular-nums'] }}>{`${at + 1} of ${questions.length}`}</Text> : null}
      </View>
      <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>{q.english}</Text>
      <PickFooter
        answered={answered}
        next={last ? 'Show the text' : 'Next'}
        onNext={() => (last ? onAnswered(picks) : setAt(at + 1))}
        giveUp={{ label: "I don't know", onPress: () => choose(null) }}
      >
        {q.choices.map((choice, i) => (
          <AnswerChoice key={i} state={answerStateOf(answered, i === q.answer, picks[q.key] === i)} label={choice.english} onPress={() => choose(i)} />
        ))}
        {unit && answered && line && showsAnswerLine(questions, at) ? (
          <Reveal rise={6}><Evidence line={line} index={q.line} word={null} textStyle={textStyle} onPlay={line.audio ? () => onPlayLine(q.line) : null} /></Reveal>
        ) : null}
      </PickFooter>
      <Help>{unit ? 'Asked before you see the words.' : "These are the text's own questions, asked before you see the words."}</Help>
    </Reveal>
  );
}

/** How it went by ear, above the words once they show, with each one missed and the line that says it. */
export function ReaderEarResult({ result, playing, onPlayLine }: { result: EarResult; playing: number | null; onPlayLine: (line: number) => void }) {
  const c = useTheme();
  const all = result.missed.length === 0;
  return (
    <Reveal style={{ gap: space.m }}>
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
    </Reveal>
  );
}
