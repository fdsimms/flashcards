import { useEffect, useState } from 'react';
import type { Language } from '../../reader/api';
import { LANGUAGES } from '../../reader/languages';
import type { DrillQuestionIn } from '../../core/grammarDrills';
import { speakerForms } from '../../tools/frames';
import { fillersIn, verbsIn } from '../../tools/skills';
import { buildTest, drawSources, stepPoints, studiedSteps, type TestQuestion, type WrittenTest } from '../../tools/weeklyTest';
import { useApp } from '../AppContext';
import { loadParticle } from '../speakerPref';
import type { Card, Note } from '../../core/types';

/** How long a test waits for the week's passage and mistakes to be written, asking every `ASK_EVERY_MS`, before going on without them. */
const WAIT_MS = 30_000;
const ASK_EVERY_MS = 3_000;
/** Gaps asked of the grammar drills' stock. */
const GAPS = 10;

type Gap = Extract<DrillQuestionIn, { kind: 'gap' }>;

/**
 * A weekly test's questions in `language` (src/tools/weeklyTest.ts): drawn from the skill cards studied, with the grammar
 * drills' gaps and the week's passage and mistakes from Read & Listen's server when it's on and can be reached, and
 * without them when it can't. Drawn again for each `sitting`. `waiting` says what it's doing until they're ready.
 */
export function useWeeklyTestQuestions(input: { collection: { notes: Note[]; cards: Card[]; loaded: boolean }; language: Language; deck: string | undefined; week: string; count: number; listening: boolean; typing: boolean; sitting: number }): { questions: TestQuestion[] | null; waiting: string } {
  const { reader } = useApp();
  const api = reader.api;
  const { collection } = input;
  const [questions, setQuestions] = useState<TestQuestion[] | null>(null);
  const [waiting, setWaiting] = useState('Getting your test ready');
  const { language, deck, week, count, listening, typing, sitting } = input;
  const loaded = collection.loaded && count > 0;

  useEffect(() => {
    if (!loaded) return;
    let live = true;
    setQuestions(null);
    (async () => {
      const { notes, cards } = collection;
      const steps = studiedSteps(notes, cards, language);
      const points = stepPoints(steps, language);
      let gaps: Gap[] = [];
      let written: WrittenTest | null = null;
      if (api && points.length) {
        gaps = await api.drills(points, GAPS)
          .then((set) => set.questions.filter((q): q is Gap => q.kind === 'gap'), () => []);
        // The week's passage and mistakes are written once, the first time they're asked for: wait a little for them.
        const until = Date.now() + WAIT_MS;
        while (live && Date.now() < until) {
          const got = await api.weeklyTest({ language, week, points }).catch(() => null);
          if (!got || got.state !== 'writing') {
            written = got?.state === 'ready' ? { passage: got.passage ?? null, mistakes: got.mistakes ?? [] } : null;
            break;
          }
          if (live) setWaiting("Writing this week's reading questions");
          await new Promise((resolve) => setTimeout(resolve, ASK_EVERY_MS));
        }
      }
      if (!live) return;
      const sources = drawSources({
        language,
        languageName: LANGUAGES[language].name,
        steps,
        fillers: deck ? fillersIn(notes, cards)(deck) : [],
        verbs: deck ? verbsIn(notes, cards)(deck) : [],
        particle: await loadParticle(),
        speaker: speakerForms(),
        dayStartsAtHour: reader.dayStartsAtHour,
        listening,
        typing,
        gaps,
        written,
      });
      if (live) setQuestions(buildTest(sources, count));
    })();
    return () => { live = false; };
  }, [loaded, sitting]); // eslint-disable-line react-hooks/exhaustive-deps -- drawn once a sitting, not again as the collection is read on focus

  return { questions, waiting };
}
