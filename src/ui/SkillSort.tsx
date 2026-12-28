import React from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { sortSet } from '../tools/contrastSort';
import { haptic } from './haptics';
import { Button } from './kit';
import { RomanizationProvider } from './Romanization';
import type { SkillDrillState } from './SkillDrill';
import { space } from './theme';
import { SortBoard } from './tools/SortBoard';

/** A Which word fits card while its meanings are sorted (useSkillSort.ts): the step's chip over the board, then the footer's button. */
type Sort = NonNullable<SkillDrillState['sort']>;

export function SortFace({ sort, chip, autoSay, prepare, romanShown }: { sort: Sort; chip: React.ReactNode; autoSay: (text: string, speech: string) => void; prepare: (text: string, speech: string) => void; /** Settings, Show romanization and translation. */ romanShown: boolean }) {
  const language = sortSet(sort.run.setId)?.language;
  if (!language) return null;
  const { speech } = LANGUAGES[language];
  return (
    <RomanizationProvider always={romanShown}>
      {/* The padding clears the language pill CardSurface draws at the card's top edge in a mixed deck. */}
      <SortBoard run={sort.run} onPut={sort.put} say={(text) => autoSay(text, speech)} prepare={(text) => prepare(text, speech)} head={<View style={{ paddingTop: space.xxl, alignItems: 'center' }}>{chip}</View>} />
    </RomanizationProvider>
  );
}

/** Got it after a miss, and once everything is placed what comes `next`. Nothing while there's a meaning to place. */
export function SortFooter({ sort, next, onNext }: { sort: Sort; next: string; onNext: () => void }) {
  if (sort.run.wrong !== undefined) return <Button label="Got it" onPress={() => { haptic.select(); sort.readOn(); }} />;
  return sort.finished ? <Button label={next} onPress={onNext} /> : null;
}
