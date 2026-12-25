import React, { useEffect, useRef, useState } from 'react';
import { type Api, type DifficultyLevel } from '../../reader/api';
import { levelOf, newWordsStepNote, stepLevel, type NewWordsStep } from '../../reader/difficulty';
import type { Steer } from '../../reader/steer';
import { Help } from '../kit';
import { ReadSteerRow, useSteer } from './ReadSteerRow';

/** What the dial keeps across a remount, owned by the reader and cleared when a new text loads. */
export type NewWordsMemory = { base: DifficultyLevel | null; steer: Steer<NewWordsStep> };

/**
 * The New words row of the end view's "For the next ones" card, beside Length and Grammar: Fewer or
 * More steps the language's text difficulty (Settings, Reading and listening) one level, which is how many
 * words in a text are outside the deck. Steps from the level as it was when the end view opened,
 * as Length does, and shows nothing when the server can't be reached.
 * The reader's `memory` carries the level and the choice across the drills, which replace the end
 * view and so remount this.
 */
export function ReadNewWordsDial({ api, memory }: { api: Api; memory: React.MutableRefObject<NewWordsMemory> }) {
  const base = useRef<DifficultyLevel | null>(memory.current.base);
  const [ready, setReady] = useState(base.current !== null);
  const state = useSteer(memory.current.steer);
  const { step } = state;

  useEffect(() => {
    // The drills replace the end view, so this remounts after one: the reader's `memory` holds
    // the level and the choice from when the end view first opened.
    if (base.current !== null) return;
    let alive = true;
    api.progress().then((p) => {
      if (!alive) return;
      base.current = levelOf(p.next.floor);
      memory.current.base = base.current;
      setReady(true);
    }).catch(() => undefined);
    return () => { alive = false; };
    // Once, when the end view opens: `base` is the level as it was then.
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const from = base.current;
  if (!ready || !from) return null;

  const note = newWordsStepNote(from, stepLevel(from, step), step);
  return (
    <ReadSteerRow<NewWordsStep>
      label="New words"
      options={[{ value: 'fewer', label: 'Fewer' }, { value: 'same', label: 'Same' }, { value: 'more', label: 'More' }]}
      state={state}
      onChange={(next) => void memory.current.steer.choose(next, () => api.setDifficulty(stepLevel(from, next)))}
    >
      {note ? <Help>{note}</Help> : null}
    </ReadSteerRow>
  );
}
