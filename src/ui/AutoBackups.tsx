import React, { useEffect, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../core/failure';
import { autoBackupList, AUTO_BACKUP_KEEP, AUTO_BACKUP_MINUTES } from '../db/autoBackup';
import { autoBackupFiles, onAutoBackupsChanged, saveAutoBackup, useAutoBackupOn } from './autoBackup';
import { Group, Help, NavRow, SECTION_GAP, Section, SwitchRow } from './kit';

/**
 * Backup's automatic backups: the switch, and the ones kept on this iPhone, newest first. Tapping
 * one hands it to `onRestore`, which asks before restoring (Backup.tsx, `restoreAutomatic`).
 */
export function AutoBackups({ dayStartsAtHour, onRestore, disabled }: {
  dayStartsAtHour: number | undefined;
  onRestore: (name: string, label: string) => void;
  /** A backup or restore is running. */
  disabled: boolean;
}) {
  const on = useAutoBackupOn();
  const [files, setFiles] = useState<ReturnType<typeof autoBackupFiles>>([]);
  useEffect(() => {
    const read = () => { try { setFiles(autoBackupFiles()); } catch { setFiles([]); } };
    read();
    return onAutoBackupsChanged(read);
  }, []);

  const turn = async (next: boolean) => {
    try {
      await saveAutoBackup(next);
    } catch (e) {
      Alert.alert("Couldn't save this setting", failureText(e, { next: 'Try again.' }));
    }
  };

  const list = dayStartsAtHour === undefined ? { rows: [] } : autoBackupList(files, new Date(), dayStartsAtHour);
  const keep = `Franki keeps the latest ${AUTO_BACKUP_KEEP.latest}, then one a day for ${AUTO_BACKUP_KEEP.daily} days, one a week for ${AUTO_BACKUP_KEEP.weekly} weeks and one a month for ${AUTO_BACKUP_KEEP.monthly} months.`;

  return (
    <View style={{ gap: SECTION_GAP }}>
      <Group>
        <SwitchRow
          first
          label="Back up automatically"
          hint={`While Franki is open, it saves a copy to this iPhone every ${AUTO_BACKUP_MINUTES} minutes.`}
          value={!!on}
          onValueChange={turn}
        />
      </Group>
      {list.rows.length ? (
        <Section
          title="On this iPhone"
          footer={(
            <Help>
              {list.summary} {keep} They hold your decks, cards and review history, but not images or sounds. If you lose this
              iPhone you lose them too, so use Back up now to keep one somewhere else.
            </Help>
          )}
        >
          <Group accessibilityRole="list">
            {list.rows.map((r, i) => (
              <NavRow key={r.name} first={i === 0} label={r.label} detail={r.size} disabled={disabled} onPress={() => onRestore(r.name, r.label)} />
            ))}
          </Group>
        </Section>
      ) : null}
    </View>
  );
}
