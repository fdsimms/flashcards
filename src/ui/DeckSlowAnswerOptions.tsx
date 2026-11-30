import React from 'react';
import { SLOW_ANSWER_CHOICES, slowAnswerRule } from '../core/slowAnswer';
import type { DeckSettings } from '../core/types';
import { Group, Help, Section, Segments } from './kit';

/**
 * Deck options for a time limit on answering (`DeckSettings.slowAnswerSecs`): past it, Review outlines
 * Again or Hard on the answer side. It applies to the deck and its subdecks unless a subdeck sets its
 * own, so what's shown is what applies here (`slowAnswerRule`), and a change is saved as this deck's own.
 */
export function DeckSlowAnswerOptions({ deck, all, onChange }: {
  deck: string;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  onChange: (patch: DeckSettings) => void;
}) {
  const rule = slowAnswerRule(deck, all);
  return (
    <Section
      title="Answer time limit"
      footer={(
        <Help>
          {rule
            ? `If you take longer than this to tap Show answer, ${rule.rating === 2 ? 'Hard' : 'Again'} is outlined as the suggested rating. You still choose. Time away from the app, and cards you answer by typing or speaking, aren't counted.`
            : 'Off. Choose a limit to have Again or Hard suggested when you take longer than that to tap Show answer.'}
        </Help>
      )}
    >
      <Segments<number>
        options={[{ value: 0, label: 'Off' }, ...SLOW_ANSWER_CHOICES.map((n) => ({ value: n, label: `${n} s`, accessibilityLabel: `${n} seconds` }))]}
        value={rule?.secs ?? 0}
        onChange={(n) => onChange({ slowAnswerSecs: n })}
      />
      {rule ? (
        <Group>
          <Segments<number>
            options={[{ value: 1, label: 'Suggest Again' }, { value: 2, label: 'Suggest Hard' }]}
            value={rule.rating}
            onChange={(n) => onChange({ slowAnswerRating: n === 2 ? 2 : 1 })}
          />
        </Group>
      ) : null}
    </Section>
  );
}
