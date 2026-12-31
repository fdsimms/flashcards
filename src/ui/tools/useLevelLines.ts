import { useEffect, useMemo, useRef, useState } from 'react';
import { MOST_LEVEL, mostLevel, saidLevel } from '../../core/levelLine';
import type { PitchLine } from '../../core/pitch';
import { pitchWords, type PitchWord } from '../../core/pitchWords';
import { handBack } from '../../core/slices';
import type { Language, SituationFeedback } from '../../reader/api';
import { glossesOf, glossKey } from '../../reader/cardGlosses';
import { LANGUAGES } from '../../reader/languages';
import { timedClip } from '../drillClips';
import { kept, loadKept, rememberGlosses } from '../keptGlosses';
import { lineOf, recordingLineOf } from '../pitchLines';
import type { ToolScreenProps } from './index';
import type { useSituationTakes } from './useSituationTakes';

/** A line of the owner's said almost level: their pitch, and the line said by the voice with where each word is in it. */
export interface LevelLine {
  yours: PitchLine;
  recording: PitchLine;
  recordingUri: string;
  words: PitchWord[];
}

/** The longest How it went waits for the lines to be recorded and compared. One that takes longer gets its note when it's ready. */
const WAIT_MS = 3000;

/**
 * Which of the owner's lines in a finished Thai conversation came out almost level (src/core/levelLine.ts), for the note under
 * them in How it went (LevelLineNote.tsx): at most two, and only where the words were right, so a line has one thing to fix.
 *
 * It's measured on the phone from the takes the microphone kept (`takes`), and no take is ever sent. Only a line that seems
 * level is recorded in the Azure voice (Settings, Voices), to see that it's meant to go up and down; with no voice chosen, or
 * no connection, there's nothing to compare with or to copy, and no note.
 */
export function useLevelLines({ repo, readerApi, language, takes, finished }: Pick<ToolScreenProps, 'repo' | 'readerApi'> & {
  language: Language;
  takes: ReturnType<typeof useSituationTakes>;
  /** How it went is showing. */
  finished: boolean;
}) {
  const [found, setFound] = useState<Record<number, LevelLine>>({});
  // Counts conversations checked: one that was left, or gone back into from How it went, finds nothing and lets go of no take.
  const run = useRef(0);
  useEffect(() => { if (finished) return () => { run.current++; }; }, [finished]);
  useEffect(() => () => { run.current++; }, []);
  // Each take's line, measured one after another with the thread handed back between them.
  const measured = useRef({ lines: new Map<string, Promise<PitchLine | null>>(), last: Promise.resolve() as Promise<unknown> }).current;

  return useMemo(() => {
    const measure = (uri: string) => {
      const had = measured.lines.get(uri);
      if (had) return had;
      const line = measured.last.then(handBack).then(() => lineOf(uri)).then((l) => l ?? null, () => null);
      measured.lines.set(uri, line);
      measured.last = line;
      return line;
    };
    const compared = async (text: string, yours: PitchLine): Promise<LevelLine | null> => {
      if (!readerApi) return null;
      const words = await wordsOf(readerApi, text);
      const clip = await timedClip(repo, readerApi, text, words.map((w) => w.text), LANGUAGES[language].speech);
      const recording = clip && await recordingLineOf(clip.uri);
      if (!clip || !recording || !saidLevel(yours, recording)) return null;
      return { yours, recording, recordingUri: clip.uri, words: clip.times ? pitchWords(words, clip.times, recording) : [] };
    };
    return {
      /** Measuring can start while the feedback is still being written. */
      start: (indexes: Iterable<number>) => {
        if (language !== 'th') return;
        for (const i of indexes) { const uri = takes.of(i); if (uri) void measure(uri); }
      },
      /**
       * The feedback came. Lets go of the takes no line needs, and settles once the level lines are known, or after
       * `WAIT_MS`. `said` is what the owner said, by its place in the conversation.
       */
      judge: async (lines: SituationFeedback['lines'], said: ReadonlyMap<number, string>) => {
        const mine = ++run.current;
        setFound({});
        const wrong = lines.filter((l) => l.verdict !== 'right').map((l) => l.index);
        const right: { index: number; yours: PitchLine }[] = [];
        for (const { index } of language === 'th' ? lines.filter((l) => l.verdict === 'right') : []) {
          const uri = takes.of(index);
          const yours = uri && said.get(index) ? await measure(uri) : null;
          if (yours) right.push({ index, yours });
        }
        if (run.current !== mine) return;
        const seem = mostLevel(right);
        takes.keepOnly([...wrong, ...seem.map((l) => l.index)]);
        if (!seem.length) return;
        const comparing = (async () => {
          const level: Record<number, LevelLine> = {};
          for (const { index, yours } of seem) {
            if (Object.keys(level).length === MOST_LEVEL) break;
            const line = await compared(said.get(index)!, yours);
            if (run.current !== mine) return;
            if (line) { level[index] = line; setFound({ ...level }); }
          }
          takes.keepOnly([...wrong, ...Object.keys(level).map(Number)]);
        })();
        await Promise.race([comparing, new Promise((resolve) => { setTimeout(resolve, WAIT_MS); })]);
      },
      of: (index: number): LevelLine | undefined => found[index],
    };
  }, [repo, readerApi, language, takes, measured, found]);
}

/** The line split into its words with how each is said, as its words to tap have it (useSentenceGloss). None while the server can't say. */
async function wordsOf(api: NonNullable<ToolScreenProps['readerApi']>, text: string) {
  await loadKept();
  const had = kept.get(glossKey('th', text));
  if (had) return had;
  try {
    const request = { language: 'th' as const, sentences: [{ text, english: '' }] };
    const answer = await api.glosses('th', request.sentences);
    if (!answer.ready) return [];
    const got = glossesOf(request, answer.sentences);
    rememberGlosses(got);
    return new Map(got).get(glossKey('th', text)) ?? [];
  } catch {
    return [];
  }
}
