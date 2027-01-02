import React, { useCallback, useRef, useState } from 'react';
import { Alert, View } from 'react-native';
import { failureText } from '../core/failure';
import type { Api, EarlierOutcome, Language } from '../reader/api';
import { Icon, Text, TextButton } from './kit';
import { mistakeTakenBack } from './mistakesFound';
import { space, type, useTheme } from './theme';

/** A correction Claude made, as it's said to be no mistake: its id on the server, and for a case mistake the case, for its miss in Which case. */
export interface Dismissable { id: number; case?: string | null; governor?: string | null }

// One at a time, so Undo never reaches the server before what it undoes.
let last: Promise<unknown> = Promise.resolve();

/**
 * Says that a correction was no mistake, or takes that back (src/reader/notMistake.ts). Resolves to what it changed of
 * the mistakes from before, or null when it couldn't be saved, which it has told the learner. `next`: what to do then.
 */
export function sayNotAMistake(api: Api, language: Language, correction: Dismissable, dismissed: boolean, next = 'Try again.'): Promise<EarlierOutcome[] | null> {
  const mine = last.then(async () => {
    try {
      const went = await api.notAMistake(correction.id, dismissed);
      mistakeTakenBack(api, language, correction, !dismissed);
      return went;
    } catch (e) {
      Alert.alert("Couldn't save this change", failureText(e, { next }));
      return null;
    }
  });
  last = mine;
  return mine;
}

/** The corrections on a screen said to be no mistake, for one that keeps them nowhere else. It shows at once, and goes back if it couldn't be saved. */
export function useNotMistakes(api: Api | null | undefined, language: Language) {
  const [dismissed, setDismissed] = useState<ReadonlySet<number>>(() => new Set());
  const now = useRef({ api, language });
  now.current = { api, language };
  const mark = useCallback(async (correction: Dismissable, on: boolean) => {
    const put = (to: boolean) => setDismissed((d) => { const next = new Set(d); if (to) next.add(correction.id); else next.delete(correction.id); return next; });
    const { api: to, language: of } = now.current;
    if (!to) return;
    put(on);
    if (!await sayNotAMistake(to, of, correction, on)) put(!on);
  }, []);
  return { dismissed, mark };
}

/**
 * Under a correction Claude made: Not a mistake, for a line the phone misheard or Claude got wrong. Once tapped it says
 * so, with Undo. It never comes back in a conversation and is counted nowhere. `means`: what else it does here.
 */
export function NotAMistake({ dismissed, onChange, means = "It won't come back." }: { dismissed: boolean; onChange: (dismissed: boolean) => void; means?: string }) {
  const c = useTheme();
  if (!dismissed) return <TextButton small label="Not a mistake" onPress={() => onChange(true)} style={{ alignSelf: 'flex-start' }} />;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.s, alignSelf: 'stretch' }}>
      <Icon name="checkmark" size={16} color={c.goodInk} weight="semibold" />
      <Text style={{ ...type.footnote, color: c.goodInk, flex: 1 }}>{`Not a mistake. ${means}`}</Text>
      <TextButton small label="Undo" accessibilityLabel="Undo Not a mistake" onPress={() => onChange(false)} />
    </View>
  );
}
