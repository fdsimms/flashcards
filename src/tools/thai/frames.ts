import type { Particle } from '../../reader/lessons';
import type { Ending, FramePattern } from '../frames';

/*
 * Thai's frames (src/tools/frames.ts): everyday polite speech, no formal register, and no pronoun,
 * since Thai drops it and which one to say depends on who is talking. Romanized in the deck's own
 * system (the Omnilanguage note guide: aa long, ue, ae/aae, aw/aaw, ə; a final ย as i, a final ว as o or u).
 * Hand-written; a Thai speaker's check is worth more than the tests here. Two to look at first:
 * "need" is ต้องการ, which is everyday at a counter but is not what a friend would say; and
 * "get-to" is the usual ไป ... ยังไง, with the place as the whole slot.
 */
export const THAI_FRAMES: Readonly<Record<string, FramePattern>> = {
  'go-to': { text: 'อยากไป_', roman: 'yàak bpai _' },
  'where-is': { text: '_อยู่ที่ไหน', roman: '_ yùu thîi-nǎi' },
  'do-you-have': { text: 'มี_ไหม', roman: 'mii _ mǎi' },
  // A request, not a question, so a woman ends it with ค่ะ: ขอน้ำหน่อยค่ะ.
  'can-i-have': { text: 'ขอ_หน่อย', roman: 'khǎaw _ nàwi', kind: 'statement' },
  'how-much': { text: '_เท่าไหร่', roman: '_ thâo-rài' },
  'looking-for': { text: 'หา_อยู่', roman: 'hǎa _ yùu' },
  'need': { text: 'ต้องการ_', roman: 'dtâawng-gaan _' },
  'like': { text: 'ชอบ_', roman: 'châawp _' },
  'get-to': { text: 'ไป_ยังไง', roman: 'bpai _ yang-ngai' },
  // Thai helps with an action, not a thing, so the slot takes a verb (รอ, เปิด, ดู) and English asks "Can you ___ for me?"
  // A verb alone is how a counter or a friend asks; tag the word `eng::open_it` for a prompt that reads "Can you open it for me?".
  'help': { text: 'ช่วย_หน่อยได้ไหม', roman: 'chûai _ nàwi dâai mǎi', english: 'Can you {} for me?', slot: ['action'] },
};

/** The endings of the Thai polite-ending setting (Settings, Lessons): a man's ครับ on everything, a woman's คะ on a question and ค่ะ on a statement. */
export const THAI_ENDINGS: Record<Particle, { statement: Ending; question: Ending }> = {
  khrap: { statement: { text: 'ครับ', roman: 'khráp' }, question: { text: 'ครับ', roman: 'khráp' } },
  kha: { statement: { text: 'ค่ะ', roman: 'khâ' }, question: { text: 'คะ', roman: 'khá' } },
};
