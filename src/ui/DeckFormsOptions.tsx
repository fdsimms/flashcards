import { useRouter } from 'expo-router';
import React from 'react';
import { FORM_PROMPT_CHOICES, formsSettings } from '../core/forms';
import { LOOKALIKE_DAY_CHOICES, lookalikeSettings } from '../core/lookalikes';
import { aspectCheckOn } from '../core/aspectCheck';
import { inheritedSetting } from '../core/deckTree';
import { GURU_INTERVAL_DAYS } from '../core/progress';
import { WAIT_DAY_CHOICES, waitSettings } from '../core/reverseHold';
import type { DeckSettings } from '../core/types';
import { Group, Help, NavRow, Section, Segments, SwitchRow } from './kit';

/**
 * Deck options for forms practice, verb aspect and lookalike words. They apply to the deck and its subdecks
 * unless a subdeck sets its own, so what's shown is what applies here (`formsSettings`,
 * `lookalikeSettings`), and a change is saved as this deck's own.
 */
export function DeckFormsOptions({ deck, formsApply, compoundsApply, waitApplies, aspectApplies, all, onChange }: {
  deck: string;
  /** Whether any note in the deck lists forms (`deckHasForms`); Forms practice is hidden without. */
  formsApply: boolean;
  /** Whether the deck has Russian or Polish notes (`deckHasAspectLanguage`); the verb aspect setting is hidden without. */
  aspectApplies: boolean;
  /** Whether the deck has compound words (`hasCompounds`); the compound words setting is hidden without. */
  compoundsApply: boolean;
  /** Whether the deck has reverse or listening cards; the wait settings are hidden without. */
  waitApplies: boolean;
  /** Every deck's settings, this deck's as it is now. */
  all: Map<string, DeckSettings>;
  onChange: (patch: DeckSettings) => void;
}) {
  const router = useRouter();
  const forms = formsSettings(deck, all);
  const look = lookalikeSettings(deck, all);
  const wait = waitSettings(deck, all);
  return (
    <>
      {formsApply ? (
        <>
          <Section
            title="Forms practice"
            footer={(
              <Help>
                Suggested on a card's answer side for a word new this week, one whose forms you missed last time, or one you
                haven't practiced in a month.
              </Help>
            )}
          >
            <Group>
              <SwitchRow first label="Suggest forms practice" value={forms.suggest} onValueChange={(v) => onChange({ suggestForms: v })} />
              <NavRow label="Practice forms" detail="One pattern across the words you've studied" onPress={() => router.push({ pathname: '/forms-practice', params: { deck } })} />
              <NavRow label="Practice history" detail="Forms you miss, and answers you mix up" onPress={() => router.push({ pathname: '/forms-history', params: { deck } })} />
            </Group>
          </Section>
          <Section title="Prompts each time">
            <Segments<number>
              options={FORM_PROMPT_CHOICES.map((n) => ({ value: n, label: String(n), accessibilityLabel: `${n} prompts` }))}
              value={forms.prompts}
              onChange={(n) => onChange({ formPrompts: n })}
            />
          </Section>
        </>
      ) : null}

      {aspectApplies ? (
        <Section
          title="Verb aspect"
          footer={(
            <Help>
              On the front of a Russian or Polish verb tagged imperfective or perfective, two buttons ask which it is. You can skip
              them and tap Show answer. A wrong pick only outlines Hard when you rate the card.
            </Help>
          )}
        >
          <Group>
            <SwitchRow first label="Ask imperfective or perfective" value={aspectCheckOn(deck, all)} onValueChange={(v) => onChange({ aspectCheck: v })} />
          </Group>
        </Section>
      ) : null}

      {compoundsApply ? (
        <Section
          title="Compound words"
          footer={(
            <Help>
              A word tagged compound, such as jan pali, stays out of your new cards until each of its parts (jan and pali) is a
              card you know: its next review is {GURU_INTERVAL_DAYS} days or more away. A part that isn't in your collection, or
              is suspended, doesn't wait. Cards you've already started aren't held.
            </Help>
          )}
        >
          <Group>
            <SwitchRow first label="Wait for a compound's parts" value={inheritedSetting(deck, all, 'holdCompounds') ?? false} onValueChange={(v) => onChange({ holdCompounds: v })} />
          </Group>
        </Section>
      ) : null}

      {waitApplies ? (
        <>
          <Section
            title="Meaning to word cards wait until"
            footer={(
              <Help>
                A new card that asks for the word from its meaning stays out of your new cards until the word's first card is
                scheduled this many days out. Cards you've already started aren't held.
              </Help>
            )}
          >
            <Segments<number>
              options={WAIT_DAY_CHOICES.map((d) => ({ value: d, label: d === 0 ? 'No wait' : `${d} d`, accessibilityLabel: d === 0 ? 'No wait' : `${d} days` }))}
              value={wait.reverse}
              onChange={(d) => onChange({ reverseWaitDays: d })}
            />
          </Section>
          <Section
            title="Listening cards wait until"
            footer={(
              <Help>
                The same wait for a new card that plays the word and asks what it means. Hearing a word is easier than recalling
                it, so it can come in sooner.
              </Help>
            )}
          >
            <Segments<number>
              options={WAIT_DAY_CHOICES.map((d) => ({ value: d, label: d === 0 ? 'No wait' : `${d} d`, accessibilityLabel: d === 0 ? 'No wait' : `${d} days` }))}
              value={wait.audio}
              onChange={(d) => onChange({ audioWaitDays: d })}
            />
          </Section>
        </>
      ) : null}

      <Section
        title="Lookalike words"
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
      <Section footer={<Help>Forms practice, compound word, wait and lookalike settings apply to this deck and its subdecks, unless a subdeck sets its own.</Help>} />
    </>
  );
}
