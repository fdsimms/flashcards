import React from 'react';
import { View } from 'react-native';
import { LANGUAGES } from '../reader/languages';
import { CHOICE_KINDS, type ChoiceKind, DEFAULT_PLAN_PREFS, PLAN_MINUTES, type PlanMinutes } from '../tools/plan';
import { Form } from './Ghost';
import { Group, Help, Screen, Section, SECTION_GAP, Segments, Select, SwitchRow } from './kit';
import { SheetScroll } from './SheetScroll';
import { useMaintaining } from './maintainingPref';
import { useTodayPlan } from './useTodayPlan';
import { space } from './theme';

const KIND_LABELS: Record<ChoiceKind, string> = {
  cram: "A cram's next step",
  read: 'A text to read',
  watch: 'A video or podcast from your shelf',
  ear: 'An easy text to listen to',
  listen: 'An audio lesson on your words',
  drill: 'A drill from what you missed',
  speak: 'A conversation, a game or a one-minute talk',
  write: 'A journal entry',
};

/** What a kind is, where its label doesn't say it all. */
const KIND_NOTES: Partial<Record<ChoiceKind, string>> = {
  ear: "Written so you know about 98% of its words. Its words stay hidden until you've listened.",
};

/**
 * Today's plan's settings (src/tools/plan.ts): on or off, the time a day, the language (the one with
 * the most to do, or always one), and what the plan may pick. Reviews and new words are always in it.
 */
export function TodayPlanSettings() {
  const plan = useTodayPlan();
  const prefs = plan.prefs ?? DEFAULT_PLAN_PREFS;
  const maintaining = useMaintaining();
  const auto = 'The one with the most to do';
  const names = plan.languages.map((l) => LANGUAGES[l].name);
  return (
    <Screen title="Today's plan">
      <SheetScroll gap={SECTION_GAP}>
      <Form loading={!plan.prefs} gap={SECTION_GAP}>
        <Section footer={<Help>A few things for the day at the top of Today, checked off wherever you do them. With it off, a cram you're preparing for gets its own card on Today.</Help>}>
          <Group>
            <SwitchRow first label="Show today's plan" value={prefs.on} onValueChange={(on) => void plan.savePrefs({ ...prefs, on })} />
          </Group>
        </Section>
        <Section title="Time a day" footer={<Help>Reviews always come first. They and new words are timed by how long yours usually take. When reviews would fill the time, the plan is just reviews, and new words wait.</Help>}>
          <Segments<PlanMinutes>
            options={PLAN_MINUTES.map((m) => ({ value: m, label: `${m} min` }))}
            value={prefs.minutes}
            onChange={(minutes) => void plan.savePrefs({ ...prefs, minutes })}
          />
        </Section>
        <Section title="Language" footer={<Help>{`Each day's plan is in one language.${maintaining?.size ? " Languages you're maintaining aren't picked (Settings, Decks and cards, Languages)." : ''}`}</Help>}>
          <View style={{ gap: space.m }}>
            <Select
              first
              label="Plan in"
              options={[auto, ...names]}
              value={prefs.language === 'auto' || maintaining?.has(prefs.language) ? auto : LANGUAGES[prefs.language].name}
              onChange={(v) => {
                const picked = plan.languages.find((l) => LANGUAGES[l].name === v);
                void plan.savePrefs({ ...prefs, language: picked ?? 'auto' });
              }}
            />
          </View>
        </Section>
        <Section title="What it can pick" footer={<Help>One thing to take in and one to produce, taking turns by day. A cram's step and grammar points that are due are always added.</Help>}>
          <Group>
            {CHOICE_KINDS.map((k, i) => (
              <SwitchRow key={k} first={i === 0} label={KIND_LABELS[k]} hint={KIND_NOTES[k]} value={prefs.kinds[k]} onValueChange={(on) => void plan.savePrefs({ ...prefs, kinds: { ...prefs.kinds, [k]: on } })} />
            ))}
          </Group>
        </Section>
      </Form>
      </SheetScroll>
    </Screen>
  );
}
