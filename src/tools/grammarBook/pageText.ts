import { aspectUsesText } from '../russian/aspectUses';
import { goingText } from '../russian/going';
import { contrastText } from './contrastPage';
import { usesText } from './smallWords';
import type { OwnPage } from './types';

/** What a page of the book's own says, as text, for asking Claude about it: its explanation, with what the screen draws in place of text. */
export function pageText({ id, explanation, more, contrast, shows }: OwnPage): string {
  const drawn = contrast ? contrastText(contrast) : shows === 'pairs' ? aspectUsesText() : shows === 'going' ? goingText() : '';
  return [explanation, drawn, more].filter(Boolean).join('\n\n') || usesText(id);
}
