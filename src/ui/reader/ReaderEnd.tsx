import React from 'react';
import { ScrollView, View } from 'react-native';
import type { Api, ReaderText } from '../../reader/api';
import type { CheckPicks, CheckQuestion } from '../../reader/check';
import { formatDuration, type Session } from '../../reader/session';
import type { LengthStep } from '../../reader/shelf';
import type { SteerState } from '../../reader/steer';
import { glossFor } from '../../reader/textParts';
import { CardStack } from '../CardPile';
import type { useConnectionProblem } from '../connection';
import { Figure } from '../Figure';
import { Help, Text } from '../kit';
import { Reveal } from '../motion';
import { SheetScroll } from '../SheetScroll';
import { hairline, readable, space, type, useTheme } from '../theme';
import { CheckCard } from './ReaderCheck';
import { ReadGrammarDial, type GrammarMemory } from './ReadGrammarDial';
import { ReadNewWordsDial, type NewWordsMemory } from './ReadNewWordsDial';
import { ReadSteerRow } from './ReadSteerRow';

/** What the reader's "For the next ones" rows steer: how long the next texts are, and the memory the other two rows keep across the check. */
export interface EndSteer {
  api: Api;
  length: SteerState<LengthStep>;
  onLength: (step: LengthStep) => void;
  newWords: React.MutableRefObject<NewWordsMemory>;
  grammar: React.MutableRefObject<GrammarMemory>;
}

/**
 * The reader once a text is done: how it went on the table with the check on a card, and on the sheet the words marked
 * as unknown and what the next texts should be like. With none of those the sheet is left out. The buttons that leave
 * are the reader's footer.
 */
export function ReaderEnd({ text, session, seconds, check, picks, onStartCheck, problem, steer }: {
  text: ReaderText;
  session: Session;
  /** How long the text was read or heard. */
  seconds: number;
  check: CheckQuestion[];
  /** What was picked in the check, null until it's started. */
  picks: CheckPicks | null;
  onStartCheck: () => void;
  /** The servers are out of reach, so the reading is saved here to send later; null when it was sent, or when it isn't said. */
  problem: ReturnType<typeof useConnectionProblem>;
  /** "For the next ones"; null when this text doesn't steer them. */
  steer: EndSteer | null;
}) {
  const top = (
    <Reveal style={{ gap: space.l, paddingTop: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: space.s }}>
        <Figure large centered style={{ flex: 1 }} value={`${Math.round(text.coverage * 100)}%`} label="Words you know" />
        <Figure large centered style={{ flex: 1 }} value={String(session.glossed.length)} label="Words looked up" />
        <Figure large centered style={{ flex: 1 }} value={formatDuration(seconds)} label="Time" />
      </View>
      {check.length ? <CardStack><CheckCard text={text} questions={check} picks={picks} onStart={onStartCheck} /></CardStack> : null}
    </Reveal>
  );
  if (!endHasSheet(session, problem, steer)) {
    return <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingTop: space.s, paddingBottom: space.l }}>{top}</ScrollView>;
  }
  return (
    <SheetScroll gap={space.xl} top={top}>
      {problem ? (
        <Help>{problem === 'offline'
          ? "You're offline. This reading is saved on this iPhone and will go through when you're back online."
          : "Couldn't reach your server. This reading is saved on this iPhone and will go through when the server responds."}</Help>
      ) : null}
      {session.flagged.length ? <Unknown text={text} words={session.flagged} /> : null}
      {steer ? <NextOnes steer={steer} /> : null}
    </SheetScroll>
  );
}

/** Whether there's anything for the sheet to hold, which also says what the reader's footer lies on. */
export const endHasSheet = (session: Session, problem: ReturnType<typeof useConnectionProblem>, steer: EndSteer | null): boolean => !!problem || session.flagged.length > 0 || !!steer;

/** The words marked as unknown in this text, with what each means here. */
function Unknown({ text, words }: { text: ReaderText; words: string[] }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.s }}>
      <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>Marked as unknown</Text>
      <View>
        {words.map((w, i) => (
          <View key={w} accessible style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.m, paddingVertical: space.s, borderTopWidth: i ? hairline : 0, borderTopColor: c.border }}>
            <Text style={{ ...type.headline, color: c.text, flexShrink: 1 }}>{w}</Text>
            <Text style={{ ...type.body, color: c.textSecondary, flex: 1, textAlign: 'right' }}>{glossFor(text, w) ?? ''}</Text>
          </View>
        ))}
      </View>
      <Help>You'll find these in Marked words, where you can add the ones not in your deck.</Help>
    </View>
  );
}

/** Longer or shorter, more or fewer new words, simpler or harder grammar, for the texts written from now on. */
function NextOnes({ steer }: { steer: EndSteer }) {
  const c = useTheme();
  return (
    <View style={{ gap: space.l }}>
      <View style={{ gap: space.xs }}>
        <Text accessibilityRole="header" style={{ ...type.sheetTitle, color: c.text }}>For the next ones</Text>
        <Help>Each choice saves when you tap it, for texts written from now on.</Help>
      </View>
      <ReadSteerRow<LengthStep>
        label="Length"
        options={[{ value: 'shorter', label: 'Shorter' }, { value: 'same', label: 'Same' }, { value: 'longer', label: 'Longer' }]}
        state={steer.length}
        onChange={steer.onLength}
      />
      <ReadNewWordsDial api={steer.api} memory={steer.newWords} />
      <ReadGrammarDial api={steer.api} memory={steer.grammar} />
    </View>
  );
}
