import React, { useEffect, useState } from 'react';
import { Alert, ScrollView } from 'react-native';
import { saveCollectionPrefsRecorded } from '../anki/optionsUndo';
import { FLAG_NAMES } from '../core/cardState';
import { prefsOf } from '../core/collectionPrefs';
import { failureText } from '../core/failure';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import { HoldStrip } from './HoldUndo';
import { Group, Help, NavRow, Screen, Section, SECTION_GAP } from './kit';
import { readable, space, useTheme } from './theme';
import type { UndoState } from './useUndo';

/**
 * Settings, Decks and cards, Flag names: a name of the learner's own for each flag, as Anki's Rename
 * flag gives one (`flagLabels` in the collection's config), so Review, Browse and Anki on every device
 * say it. An empty name goes back to the flag's color.
 */
export function FlagNames({ repo, undo }: { repo: Repo & AnkiLink; undo: UndoState }) {
  const c = useTheme();
  const [labels, setLabels] = useState<Record<string, string>>();
  useEffect(() => {
    repo.collectionSettings().then((cs) => setLabels(prefsOf(cs).flagLabels)).catch(() => setLabels({}));
  }, [repo, undo.version]);

  const rename = (flag: number) => {
    if (!labels) return;
    const color = FLAG_NAMES[flag];
    Alert.prompt(`Rename the ${color.toLowerCase()} flag`, `Leave it empty to call it ${color} again.`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Rename', isPreferred: true,
        onPress: async (text?: string) => {
          const name = (text ?? '').trim();
          const next = { ...labels };
          if (name && name !== color) next[String(flag)] = name;
          else delete next[String(flag)];
          try {
            const { result, change } = await saveCollectionPrefsRecorded(repo, { flagLabels: next });
            undo.record(change, { strip: true });
            setLabels(prefsOf(result).flagLabels);
          } catch (e) {
            Alert.alert("Couldn't rename the flag", failureText(e, { next: 'Try again.' }));
          }
        },
      },
    ], 'plain-text', labels[String(flag)] ?? color);
  };

  return (
    <Screen title="Flag names" floating={undo.offer ? <HoldStrip offer={undo.offer} onUndo={undo.onOffer} /> : undefined}>
      <ScrollView contentInsetAdjustmentBehavior="automatic" contentContainerStyle={{ ...readable, paddingHorizontal: space.l, paddingBottom: space.l, gap: SECTION_GAP }}>
        <Section footer={<Help>Name a flag for what you use it for. Anki and AnkiMobile show the same names after a sync.</Help>}>
          <Group>
            {[1, 2, 3, 4, 5, 6, 7].map((flag, i) => {
              const own = labels?.[String(flag)];
              return <NavRow key={flag} first={i === 0} icon={{ name: 'flag.fill', color: c.flags[flag] }} label={own ?? FLAG_NAMES[flag]} detail={own ? FLAG_NAMES[flag] : undefined} loading={!labels} onPress={() => rename(flag)} />;
            })}
          </Group>
        </Section>
      </ScrollView>
    </Screen>
  );
}
