import React from 'react';
import { DECK_OPTION_PAGES, fontsValue, onOff, type DeckOptionPage } from '../core/deckOptionPages';
import { deckCardFonts, inheritedSetting } from '../core/deckTree';
import { prioritySettings } from '../core/priority';
import { SLOW_ANSWER_CHOICES, slowAnswerRule } from '../core/slowAnswer';
import type { DeckSettings } from '../core/types';
import { Group, NavRow, Section, SwitchRow } from './kit';
import { PickerRow } from './SettingRows';

const TIME_LIMITS = [{ value: 0, label: 'Off' }, ...SLOW_ANSWER_CHOICES.map((n) => ({ value: n, label: `${n} seconds` }))];
const SUGGESTED = [{ value: 1, label: 'Again' }, { value: 2, label: 'Hard' }] as const;

/**
 * Deck options' Studying rows: subdecks one at a time (`batchBySubdeck`), Tagged cards first and Card
 * fonts (each a page of its own, `onPage`), and the answer time limit (`slowAnswerRule`: past it, Review
 * outlines Again or Hard on the answer side). They apply to the deck and its subdecks unless a subdeck
 * sets its own, so what's shown is what applies here, and a change is saved as this deck's own.
 */
export function DeckStudyingRows({ deck, all, onChange, onPage }: {
  deck: string;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  onChange: (patch: DeckSettings) => void;
  onPage: (page: DeckOptionPage) => void;
}) {
  const rule = slowAnswerRule(deck, all);
  return (
    <Section title="Studying">
      <Group>
        <SwitchRow
          first
          label="Study one subdeck at a time"
          hint="All of one subdeck, then the next, in name order. Cards you're learning again still come when due."
          value={inheritedSetting(deck, all, 'batchBySubdeck') ?? false}
          onValueChange={(v) => onChange({ batchBySubdeck: v })}
        />
        <NavRow label={DECK_OPTION_PAGES.tagged} value={onOff(prioritySettings(deck, all).on)} onPress={() => onPage('tagged')} />
        <PickerRow
          label="Answer time limit"
          hint="Taking longer than this to tap Show answer outlines a rating. You still choose."
          options={TIME_LIMITS}
          value={rule?.secs ?? 0}
          onChange={(n) => onChange({ slowAnswerSecs: n })}
        />
        {rule ? <PickerRow label="Rating outlined" options={SUGGESTED} value={rule.rating} onChange={(n) => onChange({ slowAnswerRating: n === 2 ? 2 : 1 })} /> : null}
        <NavRow label={DECK_OPTION_PAGES.fonts} value={fontsValue(deckCardFonts(deck, all))} onPress={() => onPage('fonts')} />
      </Group>
    </Section>
  );
}
