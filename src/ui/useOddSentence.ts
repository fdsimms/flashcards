import { useRef } from 'react';
import type { RecordedChange } from '../anki/changeUndo';
import type { Note } from '../core/types';
import { frameView, oddTag, type FrameQuestion } from '../tools/frames';
import type { SkillDrillState } from './SkillDrill';

/** What "This sentence is odd" does for the sentence on screen: the tag for its word's note, what Undo says, and what follows once the tag is saved. */
export interface OddOffer { noteId: string; tag: string; label: string; then: (change?: RecordedChange) => void }

/**
 * "This sentence is odd" in Review's menu (src/tools/oddSentence.ts). Review saves the tag as one of its undoable changes;
 * this puts another sentence in the odd one's place, and the odd one back when that change is undone. Both act on the
 * drill as it is once the write has finished (`latest`): a sentence marked meanwhile, or a card moved on from, stays as it is.
 * `asked` hides an answer that's showing, since the new sentence hasn't been answered.
 */
export function useOddSentence(skill: SkillDrillState, cardId: string | undefined, notes: ReadonlyMap<string, Note>, asked: () => void) {
  const latest = useRef({ skill, cardId, asked });
  latest.current = { skill, cardId, asked };
  const swaps = useRef(new Map<RecordedChange, { cardId: string; odd: FrameQuestion; now: FrameQuestion }>());
  const { sentence, drill } = skill;
  const english = sentence && drill && frameView(drill.language, sentence)?.english;
  // A sentence whose word is no note of the learner's (a name in "My name is ___") has nowhere to keep the tag.
  const offer: OddOffer | undefined = sentence && english && cardId && notes.has(sentence.filler.id) ? {
    noteId: sentence.filler.id,
    tag: oddTag(sentence.frame),
    label: `You won't see "${english}" again.`,
    then: (change) => {
      if (latest.current.cardId !== cardId) return;
      const now = latest.current.skill.replaceOdd(sentence);
      if (!now) return;
      if (change) swaps.current.set(change, { cardId, odd: sentence, now });
      latest.current.asked();
    },
  } : undefined;
  return {
    offer,
    /** Review undid a change: if it was one of these, its sentence comes back. */
    undone: (change: RecordedChange) => {
      const swap = swaps.current.get(change);
      swaps.current.delete(change);
      if (swap && latest.current.cardId === swap.cardId && latest.current.skill.putBack(swap.now, swap.odd)) latest.current.asked();
    },
  };
}
