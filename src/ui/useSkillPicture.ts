import { useState } from 'react';
import { pictureKey } from '../tools/pictureCard/deal';
import type { SkillDrillState } from './SkillDrill';

/**
 * A Picture card's question on screen, and its typing box. Review holds it, since the box under the card takes the
 * keyboard's room from the card (`useReservedKeyboard`) and the picture gets smaller to fit. Nothing for every other card.
 */
export function useSkillPicture(skill: SkillDrillState, showing: string | undefined) {
  const asked = skill.question?.kind === 'picture' && !skill.done ? skill.question : undefined;
  /** This asking of the question: one missed comes round again later. */
  const face = asked && `${showing} ${skill.results.length} ${pictureKey(asked)}`;
  const [opened, setOpened] = useState<string>();
  return {
    /** The round: the picture keeps its size through it. */
    round: showing,
    face,
    typing: !!face && opened === face && !skill.shown,
    openTyping: () => setOpened(face),
    closeTyping: () => setOpened(undefined),
    /** There are pieces on the card to drag. */
    placing: asked?.ask === 'build' && !skill.shown,
  };
}

export type SkillPicture = ReturnType<typeof useSkillPicture>;
