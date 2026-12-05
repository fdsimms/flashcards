import { grammarPoint } from '../core/grammar';
import type { CourseCardState, CourseProgress, UnitProgress } from './courses';
import { ENGLISH_SLOT, FRAMES } from './frames';

/** One row of Today's course card (src/ui/CourseCard.tsx), as it reads. */
export interface CourseRow {
  id: string;
  kind: 'words' | 'point' | 'frame' | 'scene';
  title: string;
  detail: string;
  /** Done: the words all settled, or the card settled. */
  done: boolean;
  /** Not in the deck: the words to add, or a card its Skill cards switch would write. */
  missing: boolean;
}

/** What a grammar point's or a frame's card is doing, as the row says it. */
const CARD_DETAIL: Record<CourseCardState, string> = {
  none: 'Not in your deck. Add it in Skill cards.',
  waiting: 'Starts in Review once its turn comes',
  new: 'New in Review',
  learning: 'Learning in Review',
  settled: 'Settled',
};

/**
 * The rows of a unit, in the card's order: its words, its grammar points, its frames, then its scene for Situations.
 * The words row says how many are studied, and a second line how many to add when the deck lacks some.
 */
export function courseRows(u: UnitProgress): CourseRow[] {
  const missing = u.words.length - u.inDeck;
  const words: CourseRow = {
    id: 'words', kind: 'words', title: 'Words',
    detail: `${u.started} of ${u.words.length} studied`,
    done: u.settled === u.words.length,
    missing: missing > 0,
  };
  const points = u.points.map((p): CourseRow => ({
    id: p.point, kind: 'point', title: `Grammar: ${grammarPoint(p.point)?.name ?? p.point}`,
    detail: CARD_DETAIL[p.state], done: p.state === 'settled', missing: p.state === 'none',
  }));
  const frames = u.frames.map((f): CourseRow => ({
    id: f.frame, kind: 'frame', title: `Sentence: ${FRAMES.find((x) => x.id === f.frame)?.english.replace(ENGLISH_SLOT, '___') ?? f.frame}`,
    detail: CARD_DETAIL[f.state], done: f.state === 'settled', missing: f.state === 'none',
  }));
  const scene: CourseRow = { id: 'scene', kind: 'scene', title: 'Situations', detail: u.unit.scene, done: false, missing: false };
  return [words, ...points, ...frames, scene];
}

/** How many of a unit's words the deck doesn't have yet, for the words row's second line. */
export const wordsToAdd = (u: UnitProgress): number => u.words.length - u.inDeck;

/** "Unit 3 of 24", or undefined once every unit is done. */
export function unitPlace(p: CourseProgress): string | undefined {
  return p.current === undefined ? undefined : `Unit ${p.current + 1} of ${p.units.length}`;
}
