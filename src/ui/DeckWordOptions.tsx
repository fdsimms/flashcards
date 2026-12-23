import { useRouter } from 'expo-router';
import React from 'react';
import { FORM_PROMPT_CHOICES, formsSettings } from '../core/forms';
import { LOOKALIKE_DAY_CHOICES, lookalikeSettings } from '../core/lookalikes';
import { aspectCheckOn } from '../core/aspectCheck';
import { inheritedSetting } from '../core/deckTree';
import { GURU_INTERVAL_DAYS } from '../core/progress';
import { WAIT_DAY_CHOICES, waitSettings } from '../core/reverseHold';
import type { DeckSettings } from '../core/types';
import { SENTENCE_FROM_DAYS, sentencesOn } from '../reader/heardSentence';
import { DECK_OPTION_PAGES, onOff, type DeckOptionPage } from '../core/deckOptionPages';
import { Group, Help, NavRow, Section, Segments, SwitchRow } from './kit';
import { PickerRow } from './SettingRows';

/** Deck options' Forms practice page: practice and its history, and how many prompts each time. */
export function DeckFormsPractice({ deck, all, onChange }: {
  deck: string;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  onChange: (patch: DeckSettings) => void;
}) {
  const router = useRouter();
  const forms = formsSettings(deck, all);
  return (
    <>
      <Group>
        <NavRow first label="Practice forms" detail="One pattern across the words you've studied" onPress={() => router.push({ pathname: '/forms-practice', params: { deck } })} />
        <NavRow label="Practice history" detail="Forms you miss, and answers you mix up" onPress={() => router.push({ pathname: '/forms-history', params: { deck } })} />
      </Group>
      <Section title="Prompts each time" footer={<Help>{APPLIES_BELOW}</Help>}>
        <Segments<number>
          options={FORM_PROMPT_CHOICES.map((n) => ({ value: n, label: String(n), accessibilityLabel: `${n} prompts` }))}
          value={forms.prompts}
          onChange={(n) => onChange({ formPrompts: n })}
        />
      </Section>
    </>
  );
}

/** Deck options' Lookalike words page (`lookalikeSettings`). */
export function DeckLookalikes({ deck, all, onChange }: {
  deck: string;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  onChange: (patch: DeckSettings) => void;
}) {
  const look = lookalikeSettings(deck, all);
  return (
    <>
      <Section
        footer={(
          <Help>
            After you see a word, cards for words that look like it (esperar, espero, esperanza) wait, so one doesn't give away the
            answer to the next. Cards you're still learning don't wait. When a lookalike got through anyway,
            the answer side offers to bring the card back sooner. Anki may change that date later, when it recalculates its own
            schedule.
          </Help>
        )}
      >
        <Group>
          <SwitchRow first label="Keep lookalikes apart" value={look.keepApart} onValueChange={(v) => onChange({ keepLookalikesApart: v })} />
          <SwitchRow label="Offer to show a card again sooner" value={look.offerSooner} onValueChange={(v) => onChange({ offerSooner: v })} />
        </Group>
      </Section>
      {look.keepApart ? (
        <Section title="Wait at least">
          <Segments<number>
            options={LOOKALIKE_DAY_CHOICES.map((d) => ({ value: d, label: d === 1 ? 'Until tomorrow' : `${d} days` }))}
            value={look.days}
            onChange={(d) => onChange({ lookalikeDays: d })}
          />
        </Section>
      ) : null}
      <Section footer={<Help>{APPLIES_BELOW}</Help>} />
    </>
  );
}

const APPLIES_BELOW = 'Applies to this deck and its subdecks, unless a subdeck sets its own.';
const waitOptions = WAIT_DAY_CHOICES.map((d) => ({ value: d, label: d === 0 ? 'No wait' : `${d} ${d === 1 ? 'day' : 'days'}` }));

/**
 * Deck options' Words rows: Forms practice and Lookalike words (each a page of its own, `onPage`), and
 * verb aspect, compound words, the waits for reverse and listening cards and the sentences listening cards play, each shown only where the
 * deck has what it's for. They apply to the deck and its subdecks unless a subdeck sets its own, so
 * what's shown is what applies here, and a change is saved as this deck's own.
 */
export function DeckWordRows({ deck, formsApply, compoundsApply, waitApplies, sentencesApply, aspectApplies, all, onChange, onPage }: {
  deck: string;
  /** Whether any note in the deck lists forms (`deckHasForms`); Forms practice is hidden without. */
  formsApply: boolean;
  /** Whether the deck has Russian or Polish notes (`deckHasAspectLanguage`); the verb aspect setting is hidden without. */
  aspectApplies: boolean;
  /** Whether the deck has compound words (`hasCompounds`); the compound words setting is hidden without. */
  compoundsApply: boolean;
  /** Whether the deck has reverse or listening cards; the wait settings are hidden without. */
  waitApplies: boolean;
  /** Whether its listening cards can play a sentence: there are some, and Read & Listen is on, whose server says which words a sentence has. */
  sentencesApply: boolean;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  onChange: (patch: DeckSettings) => void;
  onPage: (page: DeckOptionPage) => void;
}) {
  const wait = waitSettings(deck, all);
  return (
    <Section title="Words" footer={<Help>Studying and Words apply to this deck and its subdecks, unless a subdeck sets its own.</Help>}>
      <Group>
        {formsApply ? <NavRow first label={DECK_OPTION_PAGES.forms} onPress={() => onPage('forms')} /> : null}
        {aspectApplies ? (
          <SwitchRow first={!formsApply} label="Ask imperfective or perfective" hint="Two buttons on a verb's front. A wrong pick outlines Hard." value={aspectCheckOn(deck, all)} onValueChange={(v) => onChange({ aspectCheck: v })} />
        ) : null}
        {compoundsApply ? (
          <SwitchRow first={!formsApply && !aspectApplies} label="Wait for a compound's parts" hint={`A new compound waits until each part is ${GURU_INTERVAL_DAYS} days or more out.`} value={inheritedSetting(deck, all, 'holdCompounds') ?? false} onValueChange={(v) => onChange({ holdCompounds: v })} />
        ) : null}
        {waitApplies ? (
          <>
            <PickerRow first={!formsApply && !aspectApplies && !compoundsApply} label="Meaning to word cards wait" hint="Until the word's first card is this far out." options={waitOptions} value={wait.reverse} onChange={(d) => onChange({ reverseWaitDays: d })} />
            <PickerRow label="Listening cards wait" hint="The same wait, for cards that play the word." options={waitOptions} value={wait.audio} onChange={(d) => onChange({ audioWaitDays: d })} />
            {sentencesApply ? <SwitchRow label="Play a sentence once you know the word" hint={`For listening cards ${SENTENCE_FROM_DAYS / 7} weeks or more out.`} value={sentencesOn(deck, all)} onValueChange={(v) => onChange({ sentenceListening: v })} /> : null}
          </>
        ) : null}
        <NavRow first={!formsApply && !aspectApplies && !compoundsApply && !waitApplies} label={DECK_OPTION_PAGES.lookalikes} value={onOff(lookalikeSettings(deck, all).keepApart)} onPress={() => onPage('lookalikes')} />
      </Group>
    </Section>
  );
}
