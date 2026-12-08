import React, { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { showActionSheet } from './actionSheet';
import { savePresetMoreRecorded } from '../anki/optionsUndo';
import { refreshFromKeptCollection } from '../anki/transfer';
import { failureText } from '../core/failure';
import {
  AUTO_ANSWER_ACTIONS, AUTO_QUESTION_ACTIONS, choiceLabel, EASY_DAY_LEVELS, GATHER_ORDERS, LEECH_ACTIONS, MAX_ANSWER_SECS, MIXES,
  moreChanges, moreTexts, parseMoreTexts, REVIEW_ORDERS, SORT_ORDERS, WEEKDAYS,
  type Choices, type MoreTexts, type PresetGroup, type PresetMore,
} from '../core/presetMore';
import { presetIntro } from '../core/presetOptions';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { haptic } from './haptics';
import { HoldStrip } from './HoldUndo';
import { Button, Card, Group, Help, Loading, NavRow, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
import { OptionField } from './OptionField';
import { readable, space } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';
import { appliesTo, useConfirmDiscard, usePresetView } from './usePresetView';
import type { UndoState } from './useUndo';

export type MoreGroup = Exclude<PresetGroup, 'limits' | 'thisDeck' | 'steps' | 'scheduling'>;

/**
 * Anki options' other preset groups (src/core/presetMore.ts): Burying, Leeches, Easy days, Audio and
 * timer, Auto Advance and Display order, each its own page with its own Save, written into the Anki
 * collection (`savePresetMore`) so every deck on the preset, and every device after sync, follows.
 * Choices open an action sheet, as Taps and swipes' do; typed values are checked on Save.
 */
export function PresetMorePage({ repo, undo, deck, group, title, named }: { repo: Repo & AnkiLink; undo: UndoState; deck: string; group: MoreGroup; title: string; /** How Undo names the group (PRESET_GROUPS). */ named: string }) {
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const { preset, loadError, retry, reload } = usePresetView(repo, deck, undo.version);
  const [draft, setDraft] = useState<PresetMore>();
  const [texts, setTexts] = useState<MoreTexts>();
  const [errors, setErrors] = useState<Partial<MoreTexts>>({});
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (preset) { setDraft(preset.more); setTexts(moreTexts(preset.more)); setErrors({}); }
  }, [preset]);

  const typedChanged = !!preset && !!texts && (Object.keys(texts) as (keyof MoreTexts)[]).some((k) => texts[k] !== moreTexts(preset.more)[k]);
  const changed = !!preset && !!draft && (typedChanged || Object.keys(moreChanges(preset.more, draft)).length > 0);
  useConfirmDiscard(changed && !busy);

  const set = (patch: Partial<PresetMore>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const type = (key: keyof MoreTexts) => (text: string) => {
    setTexts((t) => (t ? { ...t, [key]: text } : t));
    setErrors((e) => ({ ...e, [key]: undefined }));
  };
  const choose = (sheetTitle: string, choices: Choices, current: number, apply: (value: number) => void) => {
    haptic.tap();
    const labels = choices.map((c) => c.label);
    showActionSheet({ title: sheetTitle, options: [...labels, 'Cancel'], cancelButtonIndex: labels.length }, (i) => {
      if (i < choices.length && choices[i].value !== current) apply(choices[i].value);
    });
  };

  const save = async () => {
    if (!preset || !draft || !texts || busy) return;
    const parsed = parseMoreTexts(draft, texts);
    if ('errors' in parsed) { setErrors(parsed.errors); return; }
    setBusy(true);
    try {
      const { change } = await savePresetMoreRecorded(repo, deck, preset.presetId, moreChanges(preset.more, parsed.more), named, () => refreshFromKeptCollection(repo));
      undo.record(change, { strip: true });
      await reload();
    } catch (e) {
      Alert.alert("Couldn't save these options", failureText(e, { next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const field = (key: keyof MoreTexts, label: string, hint?: string, keyboard: 'number-pad' | 'decimal-pad' = 'number-pad') => (
    <OptionField label={label} value={texts![key]} onChangeText={type(key)} error={errors[key]} hint={hint} keyboard={keyboard} editable={!busy} />
  );
  const switchRow = (key: keyof PresetMore, label: string, hint: string, first?: boolean) => (
    <SwitchRow first={first} label={label} hint={hint} value={draft![key] as boolean} onValueChange={(on) => set({ [key]: on })} />
  );
  const choiceRow = (key: keyof PresetMore, label: string, choices: Choices, first?: boolean) => (
    <NavRow first={first} label={label} detail={choiceLabel(choices, draft![key] as number)} disabled={busy} onPress={() => choose(label, choices, draft![key] as number, (v) => set({ [key]: v }))} />
  );

  const page = () => {
    const m = draft!;
    switch (group) {
      case 'burying': return (
        <Section footer={<Help>A note's other cards are its siblings: a reverse card, another cloze. A buried card comes back the next day.</Help>}>
          <Group>
            {switchRow('buryNew', 'Bury new siblings', "Once you answer a card, its note's other new cards wait until tomorrow.", true)}
            {switchRow('buryReviews', 'Bury review siblings', "Once you answer a card, its note's other review cards wait until tomorrow.")}
            {switchRow('buryInterdayLearning', 'Bury interday learning siblings', "The same for its learning cards with a step of a day or more.")}
          </Group>
        </Section>
      );
      case 'leeches': return (
        <>
          <Card>{field('leechThreshold', 'Leech threshold', 'How many times you can forget a card before it counts as a leech. It is tagged leech either way.')}</Card>
          <Group>{choiceRow('leechAction', 'Leech action', LEECH_ACTIONS, true)}</Group>
        </>
      );
      case 'easyDays': return (
        <Section footer={<Help>Reviews are spread away from reduced and minimum days, so fewer fall on them.</Help>}>
          <Group>
            {WEEKDAYS.map((day, i) => (
              <NavRow key={day} first={i === 0} label={day} detail={choiceLabel(EASY_DAY_LEVELS, m.easyDays[i])} disabled={busy}
                onPress={() => choose(day, EASY_DAY_LEVELS, m.easyDays[i], (v) => set({ easyDays: m.easyDays.map((x, j) => (j === i ? v : x)) }))} />
            ))}
          </Group>
        </Section>
      );
      case 'audio': return (
        <>
          <Group>
            {switchRow('autoplay', 'Play audio on its own', "A side's sounds play as soon as it shows. Off, tap a play button.", true)}
            {switchRow('replayQuestion', 'Replay the question with the answer', "Replaying on the answer side plays the question's sounds first.")}
          </Group>
          <Card>{field('maxAnswerSecs', 'Most seconds an answer counts', `From ${MAX_ANSWER_SECS.min} to ${MAX_ANSWER_SECS.max}. A longer answer is logged as this many seconds.`)}</Card>
          <Group>
            {switchRow('showTimer', 'Show answer timer', 'Seconds spent on the card, above it in Review.', true)}
            {m.showTimer ? switchRow('stopTimerOnAnswer', 'Stop the timer on the answer', 'The timer stops once the answer shows.') : null}
          </Group>
        </>
      );
      case 'autoAdvance': return (
        <>
          <Card>
            {field('questionSecs', 'Seconds on the question', '0 leaves the question up until you tap.', 'decimal-pad')}
            {field('answerSecs', 'Seconds on the answer', '0 leaves the answer up until you tap.', 'decimal-pad')}
          </Card>
          <Section footer={<Help>Auto Advance runs once you turn it on in Review's menu, for that session.</Help>}>
            <Group>
              {choiceRow('questionAction', 'Then on the question', AUTO_QUESTION_ACTIONS, true)}
              {choiceRow('answerAction', 'Then on the answer', AUTO_ANSWER_ACTIONS)}
              {switchRow('waitForAudio', 'Wait for audio', 'A side still playing its sounds moves on once they end.')}
            </Group>
          </Section>
        </>
      );
      case 'order': return (
        <>
          <Section title="New cards">
            <Group>
              {choiceRow('newGatherPriority', 'Gathered by', GATHER_ORDERS, true)}
              {choiceRow('newSortOrder', 'Sorted by', SORT_ORDERS)}
              {choiceRow('newMix', 'Among reviews', MIXES)}
            </Group>
          </Section>
          <Section title="Reviews">
            <Group>
              {choiceRow('reviewOrder', 'Sorted by', REVIEW_ORDERS, true)}
              {choiceRow('interdayLearningMix', 'Interday learning', MIXES)}
            </Group>
          </Section>
        </>
      );
    }
  };

  return (
    <Screen title={title} floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined} footer={preset && draft && texts ? <Button label="Save" onPress={save} disabled={!changed} busy={busy} /> : undefined}>
      {!preset || !draft || !texts ? <Loading error={loadError} onRetry={retry} /> : (
        <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l + bottomPadding, gap: SECTION_GAP }} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
          <Help>{presetIntro(preset.presetName)}</Help>
          {page()}
          <Help>{appliesTo(preset.decks)}</Help>
        </ScrollView>
      )}
    </Screen>
  );
}
