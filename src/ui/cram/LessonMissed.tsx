import React from 'react';
import type { Cram, CramPhrase } from '../../core/cram';
import { missedHeading, youSaidText } from '../../core/cramMissed';
import { phraseIsUsed } from '../../core/cramPhrases';
import { CheckboxRow, Group, SectionTitle } from '../kit';
import { useTheme } from '../theme';

/**
 * In lesson mode, the lines got wrong in Situations (src/core/cramMissed.ts): each said right, with what was said
 * under it, checked off once it's said at the lesson. First on the page, since they're what to raise there.
 */
export function LessonMissed({ cram, lines, labelSize, onSaid }: {
  cram: Cram;
  lines: CramPhrase[];
  labelSize?: { fontSize: number; lineHeight: number };
  onSaid: (text: string, said: boolean) => void;
}) {
  const c = useTheme();
  return (
    <>
      <SectionTitle>{missedHeading(cram, lines)}</SectionTitle>
      <Group>
        {lines.map((p, i) => {
          const said = phraseIsUsed(cram, p);
          return <CheckboxRow key={p.text} first={i === 0} big color={c.countDue} label={p.text} detail={youSaidText(p)} labelSize={labelSize} checked={said} onPress={() => onSaid(p.text, !said)} />;
        })}
      </Group>
    </>
  );
}
