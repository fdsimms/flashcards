import React, { useEffect, useState } from 'react';
import { Alert } from 'react-native';
import { saveDeckOwnRecorded } from '../anki/optionsUndo';
import { countOwnRescheduled } from '../anki/presetService';
import { refreshFromKeptCollection } from '../anki/transfer';
import { goalTarget } from '../core/dailyGoal';
import { NEW_WHILE_MAINTAINING } from '../core/maintaining';
import { hasGoal } from '../core/timeBudget';
import { failureText } from '../core/failure';
import { ownForm, parseOwnForm, type DeckOwnChange, type OwnForm } from '../core/presetMore';
import { rescheduleQuestion, RETENTION_MAX, RETENTION_MIN } from '../core/presetOptions';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { HoldStrip } from './HoldUndo';
import { Form, Unread } from './Ghost';
import { Button, Group, Help, Loading, Screen, Section, SECTION_GAP } from './kit';
import { useMaintainedDecks } from './maintainingPref';
import { NumberRow } from './SettingRows';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { usePaper } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';
import { SAMPLE_PRESET, useConfirmDiscard, usePresetView } from './usePresetView';
import type { UndoState } from './useUndo';

/**
 * Anki options' This deck only: the deck's own daily limits and desired retention, which win over its
 * preset's for this deck alone (Anki's "This deck"), and limits for today only (Anki's "Today only",
 * which Custom Study also raises), written into the deck in the Anki collection (`saveDeckOwn`). An
 * empty field takes the deck's own value off, so the preset's applies. A retention set or taken off
 * asks, with the count, whether to reschedule the deck's cards, as the Scheduling page does. While a
 * daily goal sets the deck's new card limit (src/core/dailyGoal.ts), that field shows the goal's value
 * and isn't offered.
 */
export function DeckOwnPage({ repo, undo, deck, title }: { repo: Repo & AnkiLink; undo: UndoState; deck: string; title: string }) {
  const paper = usePaper();
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const { preset, loadError, retry, reload } = usePresetView(repo, deck, undo.version);
  const [form, setForm] = useState<OwnForm>();
  const [errors, setErrors] = useState<Partial<OwnForm>>({});
  const [busy, setBusy] = useState(false);
  const [newByGoal, setNewByGoal] = useState(false);
  const maintaining = useMaintainedDecks()(deck);

  useEffect(() => {
    if (preset) { setForm(ownForm(preset.own)); setErrors({}); }
  }, [preset]);
  useEffect(() => {
    Promise.all([repo.listDeckSettings(), repo.listDeckParams()]).then(([settings, params]) => {
      const s = settings.get(deck);
      setNewByGoal(hasGoal(s) && goalTarget(deck, s, params) === 'anki');
    }, () => setNewByGoal(false));
  }, [repo, deck, undo.version]);

  const changed = !!preset && !!form && (Object.keys(form) as (keyof OwnForm)[]).some((k) => form[k] !== ownForm(preset.own)[k]);
  useConfirmDiscard(changed && !busy);

  const edit = (key: keyof OwnForm) => (text: string) => {
    setForm((f) => (f ? { ...f, [key]: text } : f));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };

  const write = async (change: DeckOwnChange, reschedule: boolean) => {
    try {
      const { change: recorded } = await saveDeckOwnRecorded(repo, deck, change, { reschedule, refresh: () => refreshFromKeptCollection(repo) });
      undo.record(recorded, { strip: true });
      await reload();
    } catch (e) {
      Alert.alert("Couldn't save these settings", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const save = async () => {
    if (!preset || !form || busy) return;
    const parsed = parseOwnForm(preset.own, form);
    if ('errors' in parsed) { setErrors(parsed.errors); return; }
    const change = parsed.change;
    setBusy(true);
    let count = 0;
    if (change.desiredRetention !== undefined) {
      try {
        count = await countOwnRescheduled(repo, deck);
      } catch (e) {
        Alert.alert("Couldn't save these settings", failureText(e, { next: 'Try again.' }));
        setBusy(false);
        return;
      }
    }
    if (count === 0) { await write(change, false); return; }
    const q = rescheduleQuestion(count, change.desiredRetention ?? preset.options.desiredRetention);
    Alert.alert(q.title, q.message, [
      { text: 'Reschedule', style: 'default', isPreferred: true, onPress: () => { void write(change, true); } },
      { text: 'Keep dates', onPress: () => { void write(change, false); } },
      { text: 'Cancel', style: 'cancel', onPress: () => setBusy(false) },
    ], { cancelable: false });
  };

  const field = (key: keyof OwnForm, label: string, opts: { placeholder?: string; hint?: string; editable?: boolean; keyboard?: 'decimal-pad'; first?: boolean } = {}) => (
    <NumberRow first={opts.first} label={label} value={form?.[key] ?? ''} onChangeText={edit(key)} error={errors[key]} hint={opts.hint} placeholder={opts.placeholder} keyboard={opts.keyboard} editable={!busy && opts.editable !== false} />
  );

  const loading = !preset || !form;
  const shown = preset ?? SAMPLE_PRESET;
  return (
    <Screen title={title} floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined} {...sheetFooter(paper, loading && loadError ? null : <Button label="Save" onPress={save} disabled={!changed} busy={busy} />)}>
      {loading && loadError ? <Loading error={loadError} onRetry={retry} /> : (
        <SheetScroll gap={SECTION_GAP} keyboard={bottomPadding} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <Form loading={loading} gap={SECTION_GAP}>
          <Unread><Help>{`These are ${deck}'s own and win over the preset's. The other decks on "${shown.presetName}" keep theirs.`}</Help></Unread>
          <Section title={deck} footer={<Help>Leave a field empty to use the preset's.</Help>}>
            <Group>
              {field('newLimit', 'New cards per day', newByGoal
                ? { first: true, editable: false, hint: maintaining ? NEW_WHILE_MAINTAINING : 'Set by your daily goal. Turn the goal off in Deck options to set it yourself.' }
                : { first: true, ...(maintaining ? { hint: NEW_WHILE_MAINTAINING } : {}), placeholder: `Preset's: ${shown.options.newPerDay}` })}
              {field('reviewLimit', 'Maximum reviews per day', { placeholder: `Preset's: ${shown.options.reviewsPerDay}` })}
              {field('desiredRetention', 'Desired retention', {
                keyboard: 'decimal-pad',
                placeholder: `Preset's: ${shown.options.desiredRetention.toFixed(2)}`,
                hint: `Between ${RETENTION_MIN.toFixed(2)} and ${RETENTION_MAX.toFixed(2)}, for this deck's cards and not its subdecks'. Changing it asks whether to move the due dates of cards already scheduled.`,
              })}
            </Group>
          </Section>
          <Section title="Today only" footer={<Help>From tomorrow the limits above apply again. Custom Study's extra cards are set here too.</Help>}>
            <Group>
              {field('newToday', 'New cards today', { first: true, placeholder: 'None' })}
              {field('reviewToday', 'Reviews today', { placeholder: 'None' })}
            </Group>
          </Section>
        </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}
