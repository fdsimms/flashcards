import React, { useState } from 'react';
import { View } from 'react-native';
import type { PartCheck } from '../core/nounAnswer';
import type { TypedComparison } from '../core/typedCompare';
import { haptic } from './haptics';
import { Icon, Tappable, Text } from './kit';
import { MarkCorrect } from './MarkCorrect';
import { Reveal } from './motion';
import { NounParts } from './NounParts';
import { MIN_TAP, radius, smooth, space, type, useTheme } from './theme';
import { ComparisonLine, Parts, useComparisonStyle } from './TypedDiff';

/** What was typed or said with its wrong letters struck out, how close it was, and Mark correct when it was a miss. */
function Compared({ comparison, spoken, lang, mark, note }: { comparison: TypedComparison; spoken: boolean; lang?: string; mark?: { marked: boolean; onMark: (correct: boolean) => void }; note?: string }) {
  const c = useTheme();
  const style = useComparisonStyle(comparison, 'title', lang);
  const [open, setOpen] = useState(false);
  const given = comparison.typed.length > 0;
  return (
    <View style={{ borderWidth: 1, borderColor: c.border, borderRadius: radius.m, ...smooth, paddingHorizontal: space.m, paddingVertical: space.s, gap: space.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s }}>
        {/* Side by side while both fit; a long word or larger text puts how close it was on the next line. */}
        <View style={{ flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', columnGap: space.m, rowGap: space.xs }}>
          {given ? (
            <View style={{ flexShrink: 1 }}>
              <Text style={{ ...type.footnote, color: c.textSecondary }}>{spoken ? 'You said' : 'Yours'}</Text>
              <Parts parts={comparison.typed} typed lang={lang} style={{ ...style, color: c.text }} />
            </View>
          ) : null}
          <View style={{ flexShrink: 1, gap: space.xs }}>
            <ComparisonLine comparison={comparison} />
            {mark ? <MarkCorrect {...mark} /> : null}
          </View>
        </View>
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
      </View>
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
  mark?: { marked: boolean; onMark: (correct: boolean) => void };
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
  if (!comparison && !mark && !slow) return null;
  return (
    <View style={{ gap: space.s }}>
      {slow ? <Text style={{ ...type.footnote, color: c.textSecondary, textAlign: 'center' }}>{slow}</Text> : null}
      {comparison ? <Compared comparison={comparison} spoken={spoken} lang={lang} mark={mark} note={spoken ? note : undefined} /> : mark ? <MarkCorrect {...mark} /> : null}
      {partner}
      {parts ? <NounParts parts={parts} lang={lang} /> : null}
    </View>
  );
}
