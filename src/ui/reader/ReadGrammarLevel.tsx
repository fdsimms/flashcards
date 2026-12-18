import React, { useState } from 'react';
import { ApiError, type Api, type GrammarList, type GrammarPoint } from '../../reader/api';
import { jlptLevels, jlptName, knownThroughLevel } from '../../reader/grammar';
import { ErrorNote, Help, Section, Segments } from '../kit';

/**
 * "I know grammar through N_": one tap sets every point of a language with JLPT levels (Japanese)
 * by its level, the server doing it in one write (`PUT /api/grammar/level`). Nothing is stored but
 * each point's own choice, so the selected level is whichever one the points' choices match, and
 * none once a point is changed by hand. Not shown for a language without levels.
 */
export function ReadGrammarLevel({ api, points, onList }: { api: Api; points: GrammarPoint[]; onList: (list: GrammarList) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const levels = jlptLevels(points);
  if (levels.length === 0) return null;

  const pick = async (through: number) => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      onList(await api.setGrammarLevel(through));
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Couldn't set the level. Try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Section
      title="I know grammar through"
      footer={(
        <>
          <Help>
            Grammar points at that JLPT level or easier are set to Know it, unless you practice them. Harder grammar points are set to Don't know it. You can still change any grammar point below.
          </Help>
          {error ? <ErrorNote message={error} /> : null}
        </>
      )}
    >
      {/* No level selected (0) when the points' choices match none. */}
      <Segments<number>
        options={levels.map((n) => ({ value: n, label: jlptName(n), accessibilityLabel: `I know grammar through ${jlptName(n)}`, disabled: busy }))}
        value={knownThroughLevel(points) ?? 0}
        onChange={pick}
      />
    </Section>
  );
}
