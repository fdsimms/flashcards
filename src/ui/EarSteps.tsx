import React, { useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { setStepStopped } from '../anki/skillCards';
import { failureText } from '../core/failure';
import { EAR_MODE_TITLES } from '../tools/earTraining/cards';
import { EAR_GROUPS, type EarGroup, type EarMode } from '../tools/earTraining/questions';
import { useApp } from './AppContext';
import { haptic } from './haptics';
import { ErrorNote, Help, Loading, Screen, Section, SECTION_GAP } from './kit';
import { SheetScroll } from './SheetScroll';
import { SkillRowView } from './SkillRowView';
import { useEarCards } from './useEarCards';

/** One group of ear training's steps, from its row on Ear training: when each is next due and how well it's known, to stop one or start it again. */
export function EarSteps({ mode, group }: { mode: EarMode; group: EarGroup }) {
  const { repo, refresh } = useApp();
  const { notes, sections, paused, error, retry, reload } = useEarCards();
  // The note whose step is being stopped or started again.
  const [changing, setChanging] = useState<string>();
  const busy = useRef(false);
  const rows = sections.find((s) => s.mode === mode)?.groups.find((g) => g.group === group)?.rows ?? [];

  // Stop practicing or Start again on one step's row, as in Skill cards.
  const setStopped = async (noteId: string, stop: boolean) => {
    if (busy.current) return;
    busy.current = true;
    setChanging(noteId);
    try {
      const { dayStartsAtHour } = await repo.collectionSettings();
      await setStepStopped(repo, noteId, stop, paused, new Date(), dayStartsAtHour);
      haptic.success();
      await refresh();
      reload();
    } catch (e) {
      Alert.alert(stop ? "Couldn't stop practicing this step" : "Couldn't start this step again", failureText(e, { next: 'Try again.' }));
    } finally {
      busy.current = false;
      setChanging(undefined);
    }
  };

  return (
    <Screen title={EAR_GROUPS[group].title}>
      <SheetScroll gap={SECTION_GAP}>
        {!notes ? <Loading error={error} onRetry={retry} /> : (
          <>
            {error ? <ErrorNote message={error} onRetry={retry} /> : null}
            <Section title={EAR_MODE_TITLES[mode]} footer={<Help>The bar shows how well you know each step.</Help>}>
              <View>
                {rows.map((row, i) => <SkillRowView key={row.title} row={row} first={i === 0} changing={changing} onAction={(noteId, stop) => void setStopped(noteId, stop)} />)}
              </View>
            </Section>
          </>
        )}
      </SheetScroll>
    </Screen>
  );
}
