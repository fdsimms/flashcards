import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { nothing } from '../../core/ghost';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import { contrastSetsFor } from '../../tools/contrasts';
import { drawSort, nextSortSet, putOn, sortDone, sortReadOn, sortSet, type SortRun } from '../../tools/contrastSort';
import { Ghost } from '../Ghost';
import { haptic } from '../haptics';
import { EmptyState, ErrorNote } from '../kit';
import { SwipeCard, type CardMotion } from '../SwipeCard';
import { space } from '../theme';
import { ALL_SETS, NoSetsReady, setChip, SetChips, SetChipsSkeleton, useKnownSets } from './ContrastSets';
import type { ToolScreenProps } from './index';
import { FootButton } from './PracticeCard';
import { SortBoard } from './SortBoard';
import { ToolScreen, useAnswer } from './ToolScreen';
import { FOOTER_BUTTON_HEIGHT } from '../ReviewFooter';

/** The sort left when another of Similar words' modes was picked, kept while the app runs, as In a sentence keeps its question (SentenceMode.tsx). */
let left: { language: Language; only: string | undefined; run: SortRun | undefined; recent: string[] } | undefined;

/**
 * Similar words' Sort meanings (MixupsTool.tsx): the sort of a Which word fits card (src/tools/contrastSort.ts) whenever it's
 * wanted, a set after another from those whose words are all studied, or one set again and again. Nothing here grades a card or
 * changes when its card comes up.
 */
export function SortMode({ tool, repo, language, onLanguage, menu }: Pick<ToolScreenProps, 'tool' | 'repo'> & {
  language: Language;
  onLanguage: (l: Language) => void;
  /** Similar words' modes, as ToolScreen's `menu`. */
  menu: React.ReactNode[];
}) {
  const { sets: known, error, retry } = useKnownSets(repo, language);
  // The learner's own examples have no meanings to sort.
  const sets = known && known.filter((s) => sortSet(s.id));
  // Picked up from where it was left, in the same language (`left`).
  const [back] = useState(() => (left?.language === language ? left : undefined));
  const [only, setOnly] = useState<string | undefined>(back?.only);
  const recent = useRef<string[]>(back?.recent ?? []);
  const [run, setRun] = useState<SortRun | undefined>(back?.run);
  // Kept on the way out, as it is then.
  const now = useRef({ language, only, run });
  now.current = { language, only, run };
  useEffect(() => () => { left = { ...now.current, recent: recent.current }; }, []);
  const resuming = useRef(!!back?.run);
  const speech = useAnswer(repo, language);

  const deal = () => {
    const id = only ?? nextSortSet((sets ?? []).map((s) => s.id), recent.current);
    if (id) recent.current = [...recent.current.filter((r) => r !== id), id];
    setRun(id ? drawSort(id) : undefined);
  };
  // A new sort whenever the sets load or the set chosen changes.
  useEffect(() => {
    if (!sets) return;
    if (only && !sets.some((s) => s.id === only)) { setOnly(undefined); return; }
    // Coming back to the one left on screen, while its set is still there.
    if (resuming.current) {
      resuming.current = false;
      if (run && sets.some((s) => s.id === run.setId)) return;
    }
    deal();
  }, [known, only]); // eslint-disable-line react-hooks/exhaustive-deps

  const motion = useRef<CardMotion | null>(null);
  // Until the sets studied are known, the language's own first one stands in for them.
  const likely = contrastSetsFor(language)[0];
  const [sample] = useState(() => likely && drawSort(likely.id, () => 0));
  const card = (shown: SortRun, onPut: (pile: number) => void) => (
    <SwipeCard enabled={false} waiting={Infinity} top={space.s} cardKey={`${shown.setId} ${shown.deal.join(' ')}`} shown={[]} motion={motion} onRate={async () => {}}>
      <SortBoard run={shown} onPut={onPut} say={(text) => { speech.speakWhenQuiet({ text }); }} prepare={(text) => { void speech.prepare({ text }); }} />
    </SwipeCard>
  );
  return (
    <ToolScreen
      tool={tool}
      language={language}
      onLanguage={(l: Language) => { setOnly(undefined); onLanguage(l); }}
      shown={false}
      onRandomize={deal}
      onShow={() => {}}
      onMark={deal}
      fill
      // The stack's swipe back would take a rightward drag before the meaning does.
      lockGesture={!!run && !!sets && !sortDone(run)}
      footer={run && sets && run.wrong !== undefined ? <FootButton label="Got it" onPress={() => { haptic.select(); setRun(sortReadOn(run)); }} />
        : run && sets && sortDone(run) ? <FootButton label="Next" onPress={() => { haptic.select(); deal(); }} />
        // The button's room is kept, so the board stays as it is when one comes up.
        : <View style={{ height: FOOTER_BUTTON_HEIGHT }} />}
      menu={menu}
    >
      {!likely ? (
        <View style={{ padding: space.l }}>
          <EmptyState icon="rectangle.stack" title={`No ${LANGUAGES[language].name} meanings yet`} body="Choose By meaning, By ear or Your pairs in the menu." />
        </View>
      ) : error ? <View style={{ padding: space.l }}><ErrorNote message={error} onRetry={retry} /></View> : !sets ? (
        <View style={{ flex: 1 }}>
          <SetChipsSkeleton language={language} />
          <Ghost style={{ flex: 1 }}>{sample ? card(sample, nothing) : null}</Ghost>
        </View>
      ) : !sets.length ? (
        <View style={{ padding: space.l }}><NoSetsReady language={language} /></View>
      ) : (
        <View style={{ flex: 1 }}>
          <SetChips chips={[ALL_SETS, ...sets.map(setChip)]} only={only} onOnly={setOnly} />
          {run ? card(run, (pile) => setRun(putOn(run, pile))) : null}
        </View>
      )}
    </ToolScreen>
  );
}
