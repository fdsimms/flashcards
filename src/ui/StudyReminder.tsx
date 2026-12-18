import React from 'react';
import { Alert, Linking, ScrollView } from 'react-native';
import { failureText } from '../core/failure';
import type { ReminderPrefs } from '../core/reminder';
import { Group, Help, Loading, Screen, Section, SECTION_GAP, SwitchRow } from './kit';
import { TimeRow } from './SettingRows';
import { badgeAllowed, notificationsAllowed, saveReminder, useReminderPrefs } from './studyReminder';
import { space, readable } from './theme';

/**
 * Settings, Study reminder: whether Franki sends a notification each day, and at what time
 * (src/core/reminder.ts says what it holds). Off until turned on; turning it on asks iOS for
 * permission the first time.
 */
export function StudyReminder() {
  const prefs = useReminderPrefs();

  const save = async (next: ReminderPrefs) => {
    try {
      await saveReminder(next);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };

  const turn = async (on: boolean) => {
    if (!prefs) return;
    if (on && !(await notificationsAllowed(true).catch(() => false))) {
      Alert.alert(
        'Notifications are off for Franki',
        'To get a study reminder, allow notifications for Franki in the Settings app, then turn this on again.',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Open Settings', onPress: () => { Linking.openSettings().catch(() => undefined); } }],
      );
      return;
    }
    await save({ ...prefs, on });
  };

  const turnBadge = async (on: boolean) => {
    if (!prefs) return;
    if (on && !(await badgeAllowed(true).catch(() => false))) {
      Alert.alert(
        "Franki can't show a number on its icon",
        'Allow badges for Franki in the Settings app (Notifications, Franki), then turn this on again.',
        [{ text: 'Cancel', style: 'cancel' }, { text: 'Open Settings', onPress: () => { Linking.openSettings().catch(() => undefined); } }],
      );
      return;
    }
    await save({ ...prefs, badge: on });
  };

  return (
    <Screen title="Study reminder" largeTitle={false}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, padding: space.l, gap: SECTION_GAP }}>
        {!prefs ? <Loading /> : (
          <>
            <Section
              footer={(
                <Help>
                  The numbers are from the last time Franki was open, so answers given in Anki since then aren't counted. If you
                  haven't opened Franki that day, the reminder has no number.
                </Help>
              )}
            >
              <Group>
                <SwitchRow
                  first
                  label="Remind me to study"
                  hint="A notification each day with how many reviews and new cards are waiting."
                  value={prefs.on}
                  onValueChange={turn}
                />
                {prefs.on ? <TimeRow label="Time" hour={prefs.hour} minute={prefs.minute} onChange={(hour, minute) => save({ ...prefs, hour, minute })} /> : null}
              </Group>
            </Section>
            <Group>
              <SwitchRow
                first
                label="Show reviews due on the icon"
                hint="Shows how many reviews are due on Franki's icon."
                value={prefs.badge}
                onValueChange={turnBadge}
              />
            </Group>
          </>
        )}
      </ScrollView>
    </Screen>
  );
}
