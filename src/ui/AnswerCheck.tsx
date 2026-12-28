import React, { useState } from 'react';
import { View } from 'react-native';
import { answerVerdict, type AnswerVerdict } from '../core/activeRecall';
import type { PartCheck } from '../core/nounAnswer';
import { comparisonLine, type TypedComparison } from '../core/typedCompare';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { MarkCorrect } from './MarkCorrect';
import { Reveal } from './motion';
import { NounParts } from './NounParts';
import { Status } from './tools/ToolScreen';
import { hairline, LookContext, MIN_TAP, radius, smooth, space, type, useTheme, type Colors, useLook } from './theme';
import { Parts, useComparisonStyle } from './TypedDiff';

/** The least width the result's words get before the button moves under them: "Marked correct" on one line. */
const RESULT_ROOM = 160;

type Mark = { marked: boolean; onMark: (correct: boolean) => void };

/** The result's words, with Mark correct or Undo beside them. */
function ResultRow({ line, mark, children }: { line: React.ReactNode; mark?: Mark; children?: React.ReactNode }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
      {/* The button drops under the words when larger text leaves them too little room beside it. */}
      <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: space.m, rowGap: space.xs }}>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: RESULT_ROOM }}>{line}</View>
        {mark ? <MarkCorrect {...mark} /> : null}
      </View>
      {children}
    </View>
  );
}

/** A verdict's solid color, which is its rating button's, and the ink on it. `none` has no color: just an edge and plain words. */
function verdictColors(c: Colors, verdict: AnswerVerdict): { fill?: string; edge: string; ink: string } {
  if (verdict === 'right') return { fill: c.good, edge: c.good, ink: c.onRating };
  if (verdict === 'near') return { fill: c.hard, edge: c.hard, ink: c.onHard };
  if (verdict === 'miss') return { fill: c.again, edge: c.again, ink: c.onRating };
  return { edge: c.controlEdge, ink: c.text };
}

/**
 * What was typed or said with its wrong letters struck out, over a solid strip saying how close it was, with Mark
 * correct on a miss. The box has its own fill and a colored edge because the card under it can be washed in its
 * deck's color, where the theme's `border` doesn't show (the owner's choice of a solid strip, 28 December 2026,
 * over filling the whole box or a large check mark).
 */
function Compared({ comparison, spoken, heading, lang, mark, note, voice }: { comparison: TypedComparison; spoken: boolean; /** What it's headed in place of "Yours": a noun's word, over its forms' rows. */ heading?: string; lang?: string; mark?: Mark; note?: string; voice?: React.ReactNode }) {
  const c = useTheme();
  const style = useComparisonStyle(comparison, 'title', lang);
  const [open, setOpen] = useState(false);
  const given = comparison.typed.length > 0;
  const verdict = mark?.marked ? 'right' : answerVerdict(comparison, spoken);
  const { fill, edge, ink } = verdictColors(c, verdict);
  return (
    <View style={{ borderWidth: 2, borderColor: edge, borderRadius: radius.m, ...smooth, overflow: 'hidden', backgroundColor: c.bg }}>
      {given ? (
        <View style={{ paddingHorizontal: space.m, paddingVertical: space.s }}>
          <Text style={{ ...type.footnote, color: c.textSecondary }}>{spoken ? 'You said' : heading ?? 'Yours'}</Text>
          <Parts parts={comparison.typed} typed lang={lang} style={{ ...style, color: c.text }} />
        </View>
      ) : null}
      {/* On a solid fill, the button and the icons are drawn as on a marked quiz choice: white. */}
      <View style={{ backgroundColor: fill, paddingHorizontal: space.m, paddingVertical: space.s, gap: space.s }}>
        <MarkedLook on={!!fill}>
          <ResultRow
            mark={mark}
            line={(
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
                {verdict === 'right' ? <Icon name="checkmark.circle.fill" size={22} color={ink} /> : null}
                <Text style={{ ...type.headline, color: ink, flex: 1 }}>{mark?.marked ? 'Marked correct' : comparisonLine(comparison)}</Text>
              </View>
            )}
          >
            {note ? (
              <Tappable
                onPress={() => { haptic.select(); setOpen(!open); }}
                accessibilityRole="button"
                accessibilityLabel={spoken ? 'About spoken answers' : 'About this check'}
                accessibilityState={{ expanded: open }}
                style={{ width: MIN_TAP, height: MIN_TAP, marginRight: -space.s, alignItems: 'center', justifyContent: 'center' }}
              >
                <Icon name="info.circle" size={20} color={ink} />
              </Tappable>
            ) : null}
          </ResultRow>
        </MarkedLook>
        {note && open ? <Reveal rise={0}><Text style={{ ...type.footnote, color: ink }}>{note}</Text></Reveal> : null}
      </View>
      {voice ? <View style={{ borderTopWidth: hairline, borderColor: c.border, padding: space.m, gap: space.s }}>{voice}</View> : null}
    </View>
  );
}

/** One provider whether or not there's a fill, so marking an answer doesn't mount the row again. */
function MarkedLook({ on, children }: { on: boolean; children: React.ReactNode }) {
  const look = useLook();
  return <LookContext.Provider value={on ? 'marked' : look}>{children}</LookContext.Provider>;
}

/**
 * What the learner gave as the answer, checked: it goes right under the card's word (`CardBack`), so it's
 * read beside what it's compared with and never at the end of a long card. Display only: the rating is the learner's tap.
 */
export function AnswerCheck({ comparison, spoken, lang, mark, note, voice, slow, partner, parts }: {
  /** What was typed or said against the word; none when nothing was asked for. */
  comparison?: TypedComparison;
  /** It was said, so it's headed "You said". */
  spoken: boolean;
  lang?: string;
  /** Mark correct, offered on a miss. */
  mark?: Mark;
  /** What the check can't hear, behind the ⓘ (`answerNote`). */
  note?: string;
  /** How it sounded, at the foot of the comparison's box: the pitch line, its checks and the take's buttons (ReviewCheck.tsx). */
  voice?: React.ReactNode;
  /** The line saying the answer took long (`slowAnswerLine`). */
  slow?: string;
  /** The line saying it was the verb in its other aspect (`AspectPartnerTyped`). */
  partner?: React.ReactNode;
  /** A noun's article and forms, each checked on its own. */
  parts?: PartCheck[];
}) {
  const c = useTheme();
  if (!comparison && !mark && !slow) return null;
  return (
    <View style={{ gap: space.s }}>
      {slow ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{slow}</Text> : null}
      {comparison ? <Compared comparison={comparison} spoken={spoken} heading={parts ? 'Word' : undefined} lang={lang} mark={mark} note={note} voice={voice} /> : mark ? <ResultRow mark={mark} line={mark.marked ? <Status tone="good">Marked correct</Status> : null} /> : null}
      {partner}
      {parts ? <NounParts parts={parts} lang={lang} /> : null}
    </View>
  );
}
