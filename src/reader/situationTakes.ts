// The recordings of what the owner said in a Situation (docs/read-and-listen/architecture.md, Situations): each
// time the microphone closes it leaves a file, and How it went plays back the ones whose lines were corrected or said almost level.
// Which file belongs to which line, and which to delete, is decided here, pure so it's tested;
// src/ui/tools/useSituationTakes.ts deletes them. Nothing here is sent anywhere.

/** What the microphone left: the file, and the words heard in it. */
export interface Take {
  uri: string;
  text: string;
}

export interface Takes {
  /** Heard since the last line was sent, not yet any line's. */
  waiting: readonly Take[];
  /** Each sent line's own recording, by its index in the conversation. */
  byLine: Readonly<Record<number, Take>>;
}

export const NO_TAKES: Takes = { waiting: [], byLine: {} };

/** The takes kept, and the files no longer needed. */
export interface TakesChange {
  takes: Takes;
  drop: string[];
}

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();

/** The microphone closed. One in which nothing was heard isn't kept. */
export function withTake(takes: Takes, take: Take): TakesChange {
  if (!tidy(take.text)) return { takes, drop: [take.uri] };
  return { takes: { ...takes, waiting: [...takes.waiting, take] }, drop: [] };
}

/**
 * A line was sent: it takes the newest recording that says exactly its words. A line fixed by hand, typed, or
 * put together from several goes at the microphone has none, since no one file says it. The others are dropped.
 */
export function withLineSent(takes: Takes, index: number, line: string): TakesChange {
  const text = tidy(line);
  const own = [...takes.waiting].reverse().find((t) => tidy(t.text) === text);
  return {
    takes: { waiting: [], byLine: own ? { ...takes.byLine, [index]: own } : takes.byLine },
    drop: takes.waiting.filter((t) => t !== own).map((t) => t.uri),
  };
}

/** The line's turn failed and it went back in the box: its recording waits again, for when it's sent unchanged. */
export function withLineBack(takes: Takes, index: number): Takes {
  const { [index]: own, ...byLine } = takes.byLine;
  return own ? { waiting: [...takes.waiting, own], byLine } : takes;
}

/** Only these lines' recordings, once it's known which How it went plays back. */
export function onlyLines(takes: Takes, indexes: readonly number[]): TakesChange {
  const keep = new Set(indexes);
  const lines = Object.entries(takes.byLine);
  return {
    takes: { waiting: [], byLine: Object.fromEntries(lines.filter(([i]) => keep.has(Number(i)))) },
    drop: [...takes.waiting.map((t) => t.uri), ...lines.filter(([i]) => !keep.has(Number(i))).map(([, t]) => t.uri)],
  };
}

/** Every file held, for leaving the screen. */
export const everyFile = (takes: Takes): string[] => [...takes.waiting, ...Object.values(takes.byLine)].map((t) => t.uri);
