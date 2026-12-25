import { Host, Picker, Text as SwiftText } from '@expo/ui/swift-ui';
import { pickerStyle, tag } from '@expo/ui/swift-ui/modifiers';
import { usePreventRemove } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Alert, useColorScheme, View } from 'react-native';
import { loadFilteredDeck } from '../anki/filteredDeckService';
import { saveFilteredDeckRecorded } from '../anki/optionsUndo';
import { refreshFromKeptCollection } from '../anki/transfer';
import { failureText } from '../core/failure';
import { FILTERED_ORDERS, filteredDeckProblem, newFilteredDeck, SECOND_TERM, type FilteredDeckConfig } from '../core/filteredDeck';
import type { AnkiLink } from '../db/ankiLink';
import type { Repo } from '../db/repo';
import type { NoteStore } from '../anki/noteService';
import { Form } from './Ghost';
import { UnreadValue } from './SettingRows';
import { haptic } from './haptics';
import { Button, ErrorNote, Field, Group, Help, Loading, Screen, Section, SECTION_GAP, SwitchRow, Text, TextButton } from './kit';
import { sheetFooter, SheetScroll } from './SheetScroll';
import { MIN_TAP, space, type, usePaper } from './theme';
import { useKeyboardScroll } from './useKeyboardScroll';
import type { UndoState } from './useUndo';

type TermText = { search: string; limit: string; order: number };

/** A deck's one search, before what it is has been read. */
const SAMPLE_TERMS: TermText[] = [{ search: 'deck:Polski is:due', limit: '100', order: FILTERED_ORDERS[0].value }];

/**
 * A filtered deck's settings (Anki's Create Filtered Deck, and a filtered deck's options): a name,
 * one search or two, each with a limit and an order, and whether answers reschedule. Build writes it
 * into the Anki collection and gathers its cards (`saveFilteredDeckFor`); `existing` names a deck
 * being changed, which Save rebuilds. `onBuilt` gets the deck's name as stored.
 */
export function FilteredDeckEditor({ repo, undo, existing, initialSearch, onBuilt }: {
  /** The app's Undo (useUndo.ts): building joins it, with the strip on the screen it goes back to. */
  undo: UndoState;
  repo: Repo & AnkiLink & NoteStore;
  existing?: string;
  initialSearch?: string;
  onBuilt: (deck: string) => void;
}) {
  const c = usePaper();
  const dark = useColorScheme() === 'dark';
  const { scrollProps, bottomPadding } = useKeyboardScroll();
  const [base, setBase] = useState<FilteredDeckConfig>();
  const [name, setName] = useState('');
  const [terms, setTerms] = useState<TermText[]>([]);
  const [reschedule, setReschedule] = useState(true);
  const [problem, setProblem] = useState<string>();
  /** A failure, shown as an ErrorNote; `problem` is what to fix in what was typed. */
  const [failed, setFailed] = useState<string>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const done = useRef(false);

  useEffect(() => {
    let live = true;
    const fill = (cfg: FilteredDeckConfig) => {
      if (!live) return;
      setBase(cfg);
      setName(cfg.name);
      setTerms(cfg.terms.map((t) => ({ search: t.search, limit: String(t.limit), order: t.order })));
      setReschedule(cfg.reschedule);
    };
    if (existing === undefined) fill(newFilteredDeck(initialSearch ?? ''));
    else loadFilteredDeck(repo, existing).then(fill, (e) => { if (live) setLoadError(failureText(e, { what: "Couldn't load this filtered deck.", next: 'Try again.' })); });
    return () => { live = false; };
  }, [repo, existing, initialSearch]);

  const config = (): FilteredDeckConfig => ({
    ...(base ?? newFilteredDeck()),
    name,
    terms: terms.map((t) => ({ search: t.search, limit: /^\d+$/.test(t.limit.trim()) ? Number(t.limit.trim()) : NaN, order: t.order })),
    reschedule,
  });
  const changed = !!base && JSON.stringify(config()) !== JSON.stringify(base);

  usePreventRemove(changed && !busy && !done.current, ({ repeat }) => {
    Alert.alert('Discard changes?', "If you leave now, they'll be lost.", [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: repeat },
    ]);
  });

  const editTerm = (i: number, change: Partial<TermText>) => {
    setTerms((all) => all.map((t, j) => (j === i ? { ...t, ...change } : t)));
    setProblem(undefined); setFailed(undefined);
  };

  const build = async () => {
    if (busy) return;
    const cfg = config();
    const p = filteredDeckProblem(cfg);
    if (p) { setProblem(p); return; }
    setBusy(true);
    try {
      const { result: saved, change } = await saveFilteredDeckRecorded(repo, existing, cfg, () => refreshFromKeptCollection(repo));
      undo.record(change, { strip: true });
      haptic.success();
      done.current = true;
      onBuilt(saved.name);
    } catch (e) {
      setFailed(failureText(e, { what: existing ? "Couldn't save the filtered deck." : "Couldn't build the filtered deck.", next: 'Try again.' }));
    } finally {
      setBusy(false);
    }
  };

  const termFields = (t: TermText, i: number) => (
    <View key={i} style={{ gap: space.m }}>
      <View style={{ gap: space.xs }}>
        <Field
          label={terms.length === 2 ? (i === 0 ? 'First search' : 'Second search') : 'Search'}
          value={t.search}
          onChangeText={(v) => editTerm(i, { search: v })}
          autoCapitalize="none"
          autoCorrect={false}
          code
          placeholder="e.g. deck:Polski is:due"
          editable={!busy}
        />
        {i === 0 ? (
          <Text style={{ ...type.footnote, color: c.textSecondary }}>
            Anki's search, e.g. deck:Polski is:due, tag:verbs is:new, or rated:7:1 (missed in the last 7 days). Suspended and buried cards, and cards already in a filtered deck, are left out.
          </Text>
        ) : null}
      </View>
      <Field label="Limit" value={t.limit} onChangeText={(v) => editTerm(i, { limit: v })} keyboardType="number-pad" returnKeyType="done" editable={!busy} />
      <View style={{ minHeight: MIN_TAP, flexDirection: 'row', alignItems: 'center', gap: space.m }}>
        <Text style={{ ...type.body, color: c.text, flex: 1 }}>Order</Text>
        {!base ? <UnreadValue text={FILTERED_ORDERS[0].label} /> : (
        <Host matchContents colorScheme={dark ? 'dark' : 'light'} seedColor={c.accent}>
          <Picker label="Order" modifiers={[pickerStyle('menu')]} selection={t.order} onSelectionChange={(o: number) => { haptic.select(); editTerm(i, { order: o }); }}>
            {FILTERED_ORDERS.map((o) => <SwiftText key={o.value} modifiers={[tag(o.value)]}>{o.label}</SwiftText>)}
          </Picker>
        </Host>
        )}
      </View>
      {i === 1 ? <TextButton icon="minus.circle" label="Remove the second search" onPress={() => setTerms((all) => all.slice(0, 1))} disabled={busy} /> : null}
    </View>
  );

  return (
    <Screen
      title={existing ? 'Filtered deck' : 'New filtered deck'}
      {...sheetFooter(c, base || !loadError ? <Button label={existing ? 'Save and rebuild' : 'Build'} onPress={build} busy={busy} disabled={!base || (existing !== undefined && !changed)} /> : null)}
    >
      {!base && loadError ? <Loading error={loadError} /> : (
        <SheetScroll gap={SECTION_GAP} keyboard={bottomPadding} keyboardShouldPersistTaps="handled" keyboardDismissMode="interactive" {...scrollProps}>
        <Form loading={!base} gap={SECTION_GAP}>
          <Field label="Name" value={name} onChangeText={(v) => { setName(v); setProblem(undefined); setFailed(undefined); }} placeholder="e.g. Polski missed this week" editable={!busy} />
          <Section title="Cards">
            <View style={{ gap: space.l }}>
              {(base ? terms : SAMPLE_TERMS).map(termFields)}
              {terms.length === 1 ? (
                <TextButton icon="plus.circle" label="Add a second search" onPress={() => setTerms((all) => [...all, { search: SECOND_TERM.search, limit: String(SECOND_TERM.limit), order: SECOND_TERM.order }])} disabled={busy} />
              ) : null}
            </View>
          </Section>
          <Group>
            <SwitchRow
              first
              label="Reschedule cards based on my answers"
              hint="Off, it's a preview: answers don't change when cards are due."
              value={reschedule}
              onValueChange={(on) => { setReschedule(on); setProblem(undefined); setFailed(undefined); }}
            />
          </Group>
          {problem ? <Text style={{ ...type.subhead, color: c.danger }}>{problem}</Text> : null}
          {failed ? <ErrorNote message={failed} /> : null}
          {existing ? <Help>Saving empties the deck and gathers its cards again with these settings.</Help> : null}
        </Form>
        </SheetScroll>
      )}
    </Screen>
  );
}
