import React, { useEffect, useState } from 'react';
import { EAR_MODE_TITLES, earStarted, earStarts, keySteps, KNOWS_KEY } from '../tools/earTraining/cards';
import { stepsOf, type EarMode } from '../tools/earTraining/questions';
import type { Note } from '../core/types';
import { failureText } from '../core/failure';
import { useApp } from './AppContext';
import { setEarStart, useEarChoice } from './earChoice';
import { Form } from './Ghost';
import { CheckRow, Group, Help, Loading, Screen } from './kit';
import { SheetScroll } from './SheetScroll';
import { space } from './theme';

/** Ear training's "Start at": the steps every other builds on, to pick the first one to add, or none of them. A mode already added can only start earlier than it does. */
export function EarStart({ mode, onDone }: { mode: EarMode; onDone: () => void }) {
  const { repo } = useApp();
  const choice = useEarChoice();
  const [notes, setNotes] = useState<Note[]>();
  const [loadError, setLoadError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    repo.listNotes().then(
      (all) => { if (live) setNotes(all); },
      (e) => { if (live) setLoadError(failureText(e, { what: "Couldn't read your decks.", next: 'Try again.' })); },
    );
    return () => { live = false; };
  }, [repo, attempt]);
  const started = earStarted(notes ?? []);
  const at = earStarts(choice, started)[mode];
  const last = keySteps(mode);
  const latest = started[mode] ?? last;
  return (
    <Screen title={`Start ${EAR_MODE_TITLES[mode].toLowerCase()} at`}>
      <SheetScroll>
        {!notes && loadError ? <Loading error={loadError} onRetry={() => { setLoadError(null); setAttempt((n) => n + 1); }} /> : (
          // The steps are always there. Which is picked, and whether the later ones are offered, waits for the cards.
          <Form loading={!notes} gap={space.l}>
            <Help>Pick the first step you can't already do well.</Help>
            <Group accessibilityRole="radiogroup">
              {stepsOf(mode).slice(0, Math.min(latest + 1, last)).map((s, i) => (
                <CheckRow key={s.id} first={i === 0} number={i + 1} label={s.title} hint={s.detail} selected={!!notes && at === i} onPress={() => { setEarStart(mode, i); onDone(); }} />
              ))}
              {latest === last ? <CheckRow label={KNOWS_KEY[mode]} hint="Start with the steps after these" selected={!!notes && at === last} onPress={() => { setEarStart(mode, last); onDone(); }} /> : null}
            </Group>
          </Form>
        )}
      </SheetScroll>
    </Screen>
  );
}
