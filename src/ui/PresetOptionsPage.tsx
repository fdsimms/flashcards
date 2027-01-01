import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { countRescheduled } from '../anki/presetService';
import { savePresetRecorded } from '../anki/optionsUndo';
import { refreshFromKeptCollection } from '../anki/transfer';
import { failureText } from '../core/failure';
import { NEW_WHILE_MAINTAINING } from '../core/maintaining';
import { parsePresetForm, presetForm, rescheduleQuestion, RETENTION_MAX, RETENTION_MIN, type PresetForm, type PresetOptions } from '../core/presetOptions';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { HoldStrip } from './HoldUndo';
import { Form, Unread } from './Ghost';
import { Button, Group, Help, Loading, Screen, Section, SECTION_GAP } from './kit';
import { FsrsSection } from './FsrsSection';
import { OptionField } from './OptionField';
import { useMaintainedDecks } from './maintainingPref';
import { NumberRow } from './SettingRows';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { space, usePaper } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';
import { appliesTo, SAMPLE_PRESET, useConfirmDiscard, usePresetView } from './usePresetView';
import type { UndoState } from './useUndo';

/** Which of the preset's own options each of these pages edits. */
const KEYS: Record<'limits' | 'steps' | 'scheduling', (keyof PresetForm)[]> = {
  limits: ['newPerDay', 'reviewsPerDay'],
  steps: ['learnSteps', 'relearnSteps'],
  scheduling: ['maxInterval', 'desiredRetention'],
};

const SAMPLE_FORM = presetForm(SAMPLE_PRESET.options);

/**
 * Anki options' Daily limits, Steps and Scheduling pages: the preset's limits, learning steps, maximum
 * interval and desired retention, written into the Anki collection (`savePreset`) so every device follows
 * after sync. Saving a new retention asks whether to reschedule the cards it reaches (Anki's "Reschedule
 * cards on change"), with the count `countRescheduled` gives, and only when there's one to move.
 * Scheduling also has the preset's FSRS weights, with Evaluate and Optimize (FsrsSection.tsx).
 */
export function PresetOptionsPage({ repo, undo, deck, group, title }: { repo: Repo & AnkiLink; undo: UndoState; deck: string; group: keyof typeof KEYS; title: string }) {
  const paper = usePaper();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const { preset, loadError, retry, reload } = usePresetView(repo, deck, undo.version);
  const [form, setForm] = useState<PresetForm>();
  const [errors, setErrors] = useState<Partial<PresetForm>>({});
  const [busy, setBusy] = useState(false);
  const maintaining = useMaintainedDecks()(deck);

  useEffect(() => {
    if (preset) { setForm(presetForm(preset.options)); setErrors({}); }
  }, [preset]);

  const keys = KEYS[group];
  const changed = !!preset && !!form && keys.some((k) => form[k] !== presetForm(preset.options)[k]);
  useConfirmDiscard(changed && !busy);

  const edit = (key: keyof PresetForm) => (text: string) => {
    setForm((f) => (f ? { ...f, [key]: text } : f));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const write = async (options: PresetOptions, reschedule: boolean) => {
    try {
      const { change } = await savePresetRecorded(repo, deck, preset!.presetId, options, { reschedule, refresh: () => refreshFromKeptCollection(repo) });
      undo.record(change, { strip: true });
      await reload();
    } catch (e) {
      Alert.alert("Couldn't save these options", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!preset || !form || busy) return;
    const parsed = parsePresetForm(form);
    if ('errors' in parsed) { setErrors(parsed.errors); return; }
    const options = parsed.options;
    setBusy(true);
    let count = 0;
    if (Math.abs(options.desiredRetention - preset.options.desiredRetention) >= 1e-4) {
      try {
        count = await countRescheduled(repo, deck, preset.presetId);
      } catch (e) {
        Alert.alert("Couldn't save these options", failureText(e, { next: 'Try again.' }));
        setBusy(false);
        return;
      }
    }
    if (count === 0) { await write(options, false); return; }
    const q = rescheduleQuestion(count, options.desiredRetention);
    Alert.alert(q.title, q.message, [
      { text: 'Reschedule', style: 'default', isPreferred: true, onPress: () => { void write(options, true); } },
      { text: 'Keep dates', onPress: () => { void write(options, false); } },
      { text: 'Cancel', style: 'cancel', onPress: () => setBusy(false) },
    ], { cancelable: false });
  };

  // A number is typed at the right of its own row; the steps are text, so they keep a field.
  const row = (key: keyof PresetForm, label: string, opts: { keyboard?: 'decimal-pad'; hint?: string; first?: boolean } = {}) => (
    <NumberRow first={opts.first} label={label} value={(form ?? SAMPLE_FORM)[key]} onChangeText={edit(key)} error={errors[key]} hint={opts.hint} keyboard={opts.keyboard} editable={!busy} />
  );
  const field = (key: keyof PresetForm, label: string, opts: { keyboard?: 'number-pad' | 'decimal-pad' | 'default'; hint?: string; placeholder?: string } = {}) => (
    <OptionField label={label} value={(form ?? SAMPLE_FORM)[key]} onChangeText={edit(key)} error={errors[key]} hint={opts.hint} keyboard={opts.keyboard ?? 'number-pad'} placeholder={opts.placeholder} editable={!busy} />
  );

  const loading = !preset || !form;
  const shown = preset ?? SAMPLE_PRESET;
  return (
    <Screen title={title} floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined} {...sheetFooter(paper, loading && loadError ? null : <Button label="Save" onPress={save} disabled={!changed} busy={busy} />)}>
      {loading && loadError ? <Loading error={loadError} onRetry={retry} /> : (
        <SheetScroll gap={SECTION_GAP} keyboard={bottomPadding} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <Form loading={loading} gap={SECTION_GAP}>
          <Section unread title={`Preset "${shown.presetName}"`} footer={<Unread><Help>{appliesTo(shown.decks)}{group === 'limits' ? ' A deck with limits of its own keeps them.' : ''}</Help></Unread>}>
          {group === 'limits' ? (
            <Group>
              {row('newPerDay', 'New cards per day', { first: true, ...(maintaining ? { hint: NEW_WHILE_MAINTAINING } : {}) })}
              {row('reviewsPerDay', 'Maximum reviews per day')}
            </Group>
          ) : group === 'steps' ? (
            <View style={{ gap: space.m }}>
              {field('learnSteps', 'Learning steps', { keyboard: 'default', placeholder: 'e.g. 1m 10m', hint: 'On a new card for a word you already know, Good skips these.' })}
              {field('relearnSteps', 'Relearning steps', { keyboard: 'default', placeholder: 'e.g. 10m', hint: 'Use s, m, h or d after each number. Leave empty for no steps.' })}
            </View>
          ) : (
            <Group>
              {row('maxInterval', 'Maximum interval (days)', { first: true })}
              {row('desiredRetention', 'Desired retention', {
                keyboard: 'decimal-pad',
                hint: `Between ${RETENTION_MIN.toFixed(2)} and ${RETENTION_MAX.toFixed(2)}. Saving a new one asks whether to move the due dates of cards already scheduled.`,
              })}
            </Group>
          )}
          </Section>
          {preset && group === 'scheduling' ? <FsrsSection repo={repo} deck={deck} presetId={preset.presetId} presetName={preset.presetName} weights={preset.weights} reviews={preset.reviews} decks={preset.decks.length} /> : null}
        </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}
