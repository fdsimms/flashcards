/**
 * How a word's Register chip looks on a card's answer: a warning for a word that can offend, a muted
 * outline for one that's dated or bookish, the accent for an everyday casual one. Formal and technical
 * stay plain chips, and neutral has no chip at all (cards.ts). The values are the MCP's list
 * (`REGISTERS` and `REGISTER_RENAMES`, server/mcp/franki_mcp/omnilanguage.py), older spellings included.
 * Display only. Pure, so it's tested.
 */

export type RegisterLook = 'warning' | 'muted' | 'casual';

const LOOKS: Record<string, RegisterLook> = {
  vulgar: 'warning',
  dated: 'muted', archaic: 'muted', literary: 'muted',
  casual: 'casual', slang: 'casual', informal: 'casual', colloquial: 'casual', familiar: 'casual',
};

/** The look of a Register value, or undefined for one shown as a plain chip. */
export const registerLook = (register: string): RegisterLook | undefined => LOOKS[register.trim().toLowerCase()];
