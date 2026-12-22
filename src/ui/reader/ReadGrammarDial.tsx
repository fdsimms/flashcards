import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { ApiError, type Api, type GrammarList } from '../../reader/api';
import type { Steer } from '../../reader/steer';
import { grammarStepNote, hasPracticeRoom, stepGrammarUses, type GrammarStep } from '../../reader/shelf';
import { haptic } from '../haptics';
import { Button, ErrorNote, Help, Text } from '../kit';
import { ReadSteerRow, useSteer } from './ReadSteerRow';
import { radius, smooth, space, type, useTheme } from '../theme';

/** What the dial keeps across a remount, owned by the reader and cleared when a new text loads. */
export type GrammarMemory = { base: number | null; steer: Steer<GrammarStep>; list: GrammarList | null };

/**
 * The Grammar row of the end view's "For the next ones" card, beside Length: Simpler or Harder
 * changes how many times the texts written from now on may use grammar not marked yet. Harder
 * also suggests the easiest point not yet practiced or known, set to Practice on a tap (the
 * owner's approval; nothing here grades a card). Steps from the allowance as it was when the end
 * view opened, as Length does, and shows nothing when the server can't be reached or is older
 * than the dial.
 */
export function ReadGrammarDial({ api, memory }: { api: Api; memory: React.MutableRefObject<GrammarMemory> }) {
  const c = useTheme();
  const [list, setListState] = useState<GrammarList | null>(memory.current.list);
  // The list is kept with the rest of the memory so a remount after a drill shows the row at once.
  const setList = (l: GrammarList) => { memory.current.list = l; setListState(l); };
  const base = useRef<number | null>(memory.current.base);
  const state = useSteer(memory.current.steer);
  const { step } = state;
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  // The point just set to Practice, named in place of the suggestion.
  const [practicing, setPracticing] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    api.grammar().then((l) => {
      if (!alive) return;
      // After a drill this remounts: the allowance from when the end view first opened stays the
      // base, since the list now holds the one already chosen.
      if (base.current === null) {
        base.current = l.stretch?.uses ?? null;
        memory.current.base = base.current;
      }
      setList(l);
    }).catch(() => undefined);
    return () => { alive = false; };
    // Once, when the end view opens: `base` is the allowance as it was then.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const stretch = list?.stretch;
  if (!list || !stretch || base.current === null) return null;
  const from = base.current;

  // Saves go in the order tapped (reader/steer.ts), so the last list back is the newest.
  const choose = (next: GrammarStep) => {
    setError(null);
    void memory.current.steer.choose(next, async () => setList(await api.setGrammarStretch(stepGrammarUses(from, next))));
  };

  const practice = async () => {
    const point = stretch.next;
    if (!point || busy) return;
    setBusy(true);
    setError(null);
    try {
      setList(await api.setGrammar(point.id, 'practice'));
      setPracticing(point.name);
      haptic.select();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't set that. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const note = grammarStepNote(from, stepGrammarUses(from, step), step);
  return (
    <ReadSteerRow<GrammarStep>
      label="Grammar"
      options={[{ value: 'simpler', label: 'Simpler' }, { value: 'same', label: 'Same' }, { value: 'harder', label: 'Harder' }]}
      state={state}
      onChange={choose}
    >
      {note ? <Help>{note}</Help> : null}
      {step === 'harder' && practicing ? (
        <Help>{`${practicing} will be practiced in the next texts. Change it on the Grammar screen.`}</Help>
      ) : step === 'harder' && stretch.next ? (
        <View style={{ backgroundColor: c.fill, borderRadius: radius.m, padding: space.m, gap: space.s, marginTop: space.xs, ...smooth }}>
          <Text style={{ ...type.subhead, color: c.text }}>
            {'Suggested to practice: '}
            <Text style={{ fontWeight: '600' }}>{stretch.next.name}</Text>
          </Text>
          {hasPracticeRoom(list) ? (
            <Button label="Practice it" onPress={practice} busy={busy} />
          ) : (
            <Help>{`${list.max_practice} grammar points are already being practiced. Set one to Know it on the Grammar screen first.`}</Help>
          )}
        </View>
      ) : null}
      {error ? <ErrorNote message={error} /> : null}
    </ReadSteerRow>
  );
}
