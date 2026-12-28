import React, { useState } from 'react';
import { View } from 'react-native';
import type { PartCheck } from '../core/nounAnswer';
import type { TypedComparison } from '../core/typedCompare';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { MarkCorrect } from './MarkCorrect';
import { Reveal } from './motion';
import { NounParts } from './NounParts';
import { Status } from './tools/ToolScreen';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';
import { ComparisonLine, Parts, useComparisonStyle } from './TypedDiff';

/** The least width the result's words get before the button moves under them: "Marked correct" on one line. */
const RESULT_ROOM = 160;

type Mark = { marked: boolean; onMark: (correct: boolean) => void };

/** How close it was, or that it's marked correct, with Mark correct or Undo beside it. */
function ResultRow({ comparison, mark, children }: { comparison?: TypedComparison; mark?: Mark; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      {/* The button drops under the words when larger text leaves them too little room beside it. */}
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m, rowGap: space.xs }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: RESULT_ROOM }}>
          {mark?.marked ? <Status tone="good">Marked correct</Status> : comparison ? <ComparisonLine comparison={comparison} /> : null}
        </View>
        {mark ? <MarkCorrect {...mark} /> : null}
      </View>
      {children}
    </View>
  );
}

/** What was typed or said with its wrong letters struck out, and under it how close it was and Mark correct when it was a miss. */
function Compared({ comparison, spoken, heading, lang, mark, note }: { comparison: TypedComparison; spoken: boolean; /** What it's headed in place of "Yours": a noun's word, beside its forms' rows. */ heading?: string; lang?: string; mark?: Mark; note?: string }) {
  const c = useTheme();
  const style = useComparisonStyle(comparison, 'title', lang);
  const [open, setOpen] = useState(false);
  const given = comparison.typed.length > 0;
  return (
    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: radius.m, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s, gap: space.s }}>
      {given ? (
        <>
          <View>
            <Text style={{ ...type.footnote, color: c.textSecondary }}>{spoken ? 'You said' : heading ?? 'Yours'}</Text>
            <Parts parts={comparison.typed} typed lang={lang} style={{ ...style, color: c.text }} />
          </View>
          <View style={{ height: 1, marginHorizontal: -space.m, backgroundColor: c.border }} />
        </>
      ) : null}
      <ResultRow comparison={comparison} mark={mark}>
        {note ? (
          <Tappable
            onPress={() => { haptic.select(); setOpen(!open); }}
            accessibilityRole="button"
            accessibilityLabel="About spoken answers"
            accessibilityState={{ expanded: open }}
            style={{ width: MIN_TAP, height: MIN_TAP, marginRight: -space.s, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon name="info.circle" size={20} color={c.accent} />
          </Tappable>
        ) : null}
      </ResultRow>
      {note && open ? <Reveal rise={0}><Text style={{ ...type.footnote, color: c.textSecondary }}>{note}</Text></Reveal> : null}
    </View>
  );
}

/**
 * What the learner gave as the answer, checked: it goes right under the card's word (`CardBack`), so it's
 * read beside what it's compared with and never at the end of a long card. Display only: the rating is the learner's tap.
 */
export function AnswerCheck({ comparison, spoken, lang, mark, note, slow, partner, parts }: {
  /** What was typed or said against the word; none when nothing was asked for. */
  comparison?: TypedComparison;
  /** It was said, so it's headed "You said". */
  spoken: boolean;
  lang?: string;
  /** Mark correct, offered on a miss. */
  mark?: Mark;
  /** What the check can't hear, behind the ⓘ of a spoken answer (`spokenAnswerNote`). */
  note?: string;
  /** The line saying the answer took long (`slowAnswerLine`). */
  slow?: string;
  /** The line saying it was the verb in its other aspect (`AspectPartnerTyped`). */
  partner?: React.ReactNode;
  /** A noun's article and forms, each checked on its own. */
  parts?: PartCheck[];
}) {
  const c = useTheme();
  // A noun's word typed right is a row beside its forms' rows: "Exactly right." over a missed form read as contradicting it.
  const wordRow: PartCheck | undefined = parts && !spoken && !mark && comparison?.sameWords
    ? { label: 'word', expected: comparison.typed.map((p) => p.text).join(''), given: '', verdict: 'right' }
    : undefined;
  if (!comparison && !mark && !slow) return null;
  return (
    <View style={{ gap: space.s }}>
      {slow ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{slow}</Text> : null}
      {wordRow ? null : comparison ? <Compared comparison={comparison} spoken={spoken} heading={parts ? 'Word' : undefined} lang={lang} mark={mark} note={spoken ? note : undefined} /> : mark ? <ResultRow mark={mark} /> : null}
      {partner}
      {parts ? <NounParts parts={wordRow ? [wordRow, ...parts] : parts} lang={lang} /> : null}
    </View>
  );
}
