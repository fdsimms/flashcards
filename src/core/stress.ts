import type { Segment } from './highlight';

/**
 * A Russian (or Ukrainian) word with its stress mark, as the Stress field writes it (доби́ться, filled by the
 * MCP's fill_stress), split around the stressed vowel so the answer can color it as well as mark it.
 * Display only, never an input to anything. Pure, so it's tested.
 */

const ACUTE = '́';
/** A letter and the combining marks written on it, so a vowel is never split from its stress mark. */
const LETTER = /\P{M}\p{M}*/gu;

/** The text split at each letter carrying an acute, that letter (with its mark) marked; undefined when none carries one. */
export function stressSegments(text: string): Segment[] | undefined {
  const out: Segment[] = [];
  let any = false;
  for (const letter of text.match(LETTER) ?? []) {
    const marked = letter.normalize('NFD').includes(ACUTE);
    any ||= marked;
    const last = out[out.length - 1];
    if (last && last.marked === marked && !marked) last.text += letter;
    else out.push({ text: letter, marked });
  }
  return any ? out : undefined;
}
