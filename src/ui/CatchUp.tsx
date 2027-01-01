import React from 'react';
import { Alert } from 'react-native';
import { CATCH_UP_MINUTES, DEFAULT_CATCH_UP, type CatchUpPrefs } from '../core/catchUp';
import { failureText } from '../core/failure';
import { saveCatchUp, useCatchUpPrefs } from './catchUpPrefs';
import { Form } from './Ghost';
import { Help, Screen, SECTION_GAP, Section, Segments, TextButton } from './kit';
import { SheetScroll } from './SheetScroll';
import { useStudyToday } from './vacationPrefs';

/** Settings, Catching up (src/core/catchUp.ts). */
export function CatchUp() {
  const read = useCatchUpPrefs();
  const prefs = read ?? DEFAULT_CATCH_UP;
  const { today } = useStudyToday();

  const save = async (next: CatchUpPrefs) => {
    try {
      await saveCatchUp(next);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };

  return (
    <Screen title="Catching up" largeTitle={false}>
      <SheetScroll gap={SECTION_GAP}>
        <Form loading={!read} gap={SECTION_GAP}>
          <Section
            footer={(
              <Help>
                When overdue reviews would take longer than the minutes you pick, new cards pause and each day's reviews stop at that
                many minutes, the ones you're likeliest to remember first. Schedules don't change, and Anki isn't affected.
              </Help>
            )}
          >
            <Segments
              options={[{ value: 'off', label: 'Off' }, { value: 'on', label: 'On' }]}
              value={prefs.on ? 'on' : 'off'}
              onChange={(v) => save({ ...prefs, on: v === 'on' })}
            />
          </Section>
          {prefs.on ? (
            <Section title="Minutes a day">
              <Segments
                options={CATCH_UP_MINUTES.map((m) => ({ value: m, label: String(m), accessibilityLabel: `${m} minutes` }))}
                value={prefs.minutes}
                onChange={(minutes) => save({ ...prefs, minutes })}
              />
            </Section>
          ) : null}
          {prefs.on && prefs.liftedDay === today ? (
            <TextButton label="Limit today's reviews again" onPress={() => save({ ...prefs, liftedDay: undefined })} />
          ) : null}
        </Form>
      </SheetScroll>
    </Screen>
  );
}
