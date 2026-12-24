import type { Language } from '../../reader/api';
import { bookPage, grammarBook, type BookPage } from './book';
import type { SmallWord, WordUse } from './types';

/**
 * "What is it doing here?" on a small Thai word tapped in a sentence: ได้ after its verb is "can", before it "got to". It
 * reads the words around the tapped one, and says a use only where they settle it. Where they don't (ให้ between two verbs
 * can be "for", "let" or "so that"), it gives no reason and the word's uses are listed: a wrong reason is worse than a list.
 */

/** Another spelling of a small word, as it's said. */
const SPOKEN: Readonly<Record<string, string>> = { มั้ย: 'ไหม' };

/** The small word a word is, spelled exactly: undefined for any other word, and in a language with none. */
export const smallWord = (language: Language, word: string): SmallWord | undefined => grammarBook(language)?.smallWords?.find((w) => w.word === (SPOKEN[word] ?? word));

/** The small words a page is about, whose uses it shows. */
export function smallWordsOn(pageId: string): readonly SmallWord[] {
  const page = bookPage(pageId);
  return page ? (grammarBook(page.language)?.smallWords ?? []).filter((w) => w.pages.includes(pageId)) : [];
}

/** The uses of the small words a page is about, as text, for asking Claude about it. */
export const usesText = (pageId: string): string => smallWordsOn(pageId).flatMap((w) => w.uses.map((u) => `**${w.word}**, ${u.where[0].toLowerCase()}${u.where.slice(1)}: ${u.means}. ${u.text}, "${u.english}"`)).join('\n\n');

/** A word of the sentence as the reader has it (`Word`, src/reader/api.ts): its meaning tells a verb from a noun. */
export interface SentenceWord { text: string; gloss?: string | null }

/** What a tapped small word is doing. `says` is marked up as an explanation is; `use` is the one it has here. */
export interface HereIs {
  small: SmallWord;
  use?: WordUse;
  says?: string;
  pages: BookPage[];
}

/** Words the reader's splitter keeps as one with a small word inside (server/reader/.../coverage.py), and their parts. The small word meant is the last of them that is one, but for แล้วก็ and ยังไม่. */
const GLUED: Readonly<Record<string, { parts: readonly string[]; at: number }>> = {
  ไม่ได้: { parts: ['ไม่', 'ได้'], at: 1 },
  ก็ได้: { parts: ['ก็', 'ได้'], at: 1 },
  ทำให้: { parts: ['ทำ', 'ให้'], at: 1 },
  ขอให้: { parts: ['ขอ', 'ให้'], at: 1 },
  ใช่ไหม: { parts: ['ใช่', 'ไหม'], at: 1 },
  ใช่มั้ย: { parts: ['ใช่', 'ไหม'], at: 1 },
  ได้ไหม: { parts: ['ได้', 'ไหม'], at: 1 },
  หรือยัง: { parts: ['หรือ', 'ยัง'], at: 1 },
  ที่แล้ว: { parts: ['ที่', 'แล้ว'], at: 1 },
  แล้วก็: { parts: ['แล้ว', 'ก็'], at: 0 },
  ยังไม่: { parts: ['ยัง', 'ไม่'], at: 0 },
  ก็เลย: { parts: ['ก็', 'เลย'], at: 0 },
  ที่นี่: { parts: ['ที่', 'นี่'], at: 0 },
  ที่นั่น: { parts: ['ที่', 'นั่น'], at: 0 },
};

const set = (line: string): ReadonlySet<string> => new Set(line.split(' '));
/** What can come after the end of what's said: polite endings, question words of one syllable, and words that round it off. */
const ENDINGS = set('ครับ ค่ะ คะ คับ ฮะ จ้ะ จ๊ะ จ้า นะ น่ะ เนอะ ไหม หรือ เหรอ หรอ หรือเปล่า รึเปล่า หรือยัง แล้ว เลย หรอก สิ ซิ ล่ะ ละ แหละ หน่อย ด้วย เหมือนกัน จริงๆ นี่');
/** Words that start another clause, so a verb before one isn't this word's. */
const CLAUSE = set('ว่า เพราะ เพราะว่า แต่ ถ้า และ หรือ เมื่อ ตอนที่ จน');
/** Verbs a sentence may have no meaning for (a common word the deck hasn't): a word whose meaning starts "to" is one too. */
const VERBS = set('ไป มา กิน ดื่ม ทำ ซื้อ ขาย พัก พูด บอก ถาม ดู ฟัง อ่าน เขียน เรียน สอน เล่น เดิน วิ่ง ขับ นั่ง นอน ยืน เจอ หา รอ ช่วย ใช้ เปิด ปิด ลด จ่าย เอา ส่ง โทร คุย ทำงาน ว่ายน้ำ ทำอาหาร หลับ ตื่น อาบน้ำ เข้า ออก กลับ ขึ้น ลง ใส่ จอด จอง ลอง ชอบ รัก รู้ เข้าใจ จำ ลืม คิด');
/** Verbs of knowing and feeling: "got to understand" and "shall we know each other?" aren't said of them. */
const STATES = set('ชอบ รัก รู้ รู้จัก เข้าใจ จำ ลืม คิด คิดถึง ตั้งใจ หลับ ตื่น');
/** Words that go with a verb and aren't the one ได้ or เป็น is said of. */
const HELPERS = set('อย่า ห้าม จะ กำลัง กำลังจะ เคย ต้อง ควร อาจ อาจจะ คง น่าจะ อยาก อยากจะ ยัง ไม่ ก็ ได้ ให้ เป็น อยู่ คือ มี ขอ ไม่ค่อย ค่อย');
const PEOPLE = set('ผม ฉัน ดิฉัน เรา หนู คุณ เธอ เขา ท่าน พี่ น้อง พ่อ แม่ ลูก เพื่อน ครู พวกเรา พวกเขา แฟน');
const DESCRIBING = set('แพง ถูก เล็ก ใหญ่ หวาน เผ็ด เค็ม เปรี้ยว ร้อน เย็น หนาว เร็ว ช้า สั้น ยาว ไกล ใกล้ มาก น้อย ดัง เบา หนัก สูง เตี้ย แน่น หลวม');
const MOVING = set('เอา กลับ ออก เข้า ขึ้น ลง เดิน วิ่ง ขับ ส่ง พา ย้าย บิน');
const ILLNESS = set('หวัด ไข้ โรค ลม แผล มะเร็ง เบาหวาน ไข้หวัด');
/** What follows เป็น in a set phrase, where it isn't "is a". */
const NOT_A_NOUN = set('ไร อะไร ไง ไงบ้าง ยังไง อย่างไร ห่วง เวลา กันเอง ไป มา');
const TIMES = set('วัน ปี เดือน ชั่วโมง นาที สัปดาห์ อาทิตย์ คืน ครั้ง นาน');
/** What can follow ได้ after its verb and still leave it "can": how well, or where. */
const HOW_WELL = set('บ้าง นิดหน่อย อย่าง ดี ที่ แค่');
/** Nouns ที่ is said after to tell which one, and the verbs it follows before a place. */
const NAMED = set('คน สิ่ง ร้าน บ้าน ของ หนังสือ อาหาร เรื่อง ประเทศ ผู้หญิง ผู้ชาย หนัง เพลง คำ ห้อง เสื้อ รถ กระเป๋า งาน เมือง โรงแรม รูป ภาษา');
const STAYING = set('อยู่ อาศัยอยู่ พัก ทำงาน รอ นอน');
const NUMBERS = set('หนึ่ง สอง สาม สี่ ห้า หก เจ็ด แปด เก้า สิบ ยี่สิบ ร้อย พัน กี่ หลาย ครึ่ง นาน');

const isWord = (s: string) => /[\p{L}\p{N}]/u.test(s);
const isVerb = (w: SentenceWord): boolean => !HELPERS.has(w.text) && !DESCRIBING.has(w.text) && !MODAL_NOUNS.has(w.text) && (VERBS.has(w.text) || /^to (?!be\b)/i.test((w.gloss ?? '').trim()));
/** Words glossed with a verb that are said as something else here. */
const MODAL_NOUNS = set('กับ จาก ที่ ของ');
const isNumber = (s: string): boolean => NUMBERS.has(s) || /^[\d๐-๙]+$/.test(s);

/** "to speak; to talk" is "speak": undefined for a meaning that isn't a verb's. */
function verbIn(w: SentenceWord): string | undefined {
  const m = (w.gloss ?? '').trim().match(/^to ([^,;/(]+)/i);
  return m?.[1].trim() || undefined;
}

/** What the rules see: the tapped word, the words either side of it in its clause (nearest first), and the whole sentence. */
interface Around {
  before: SentenceWord[];
  after: SentenceWord[];
  /** The nearest verb before it, past its object: พูด in พูดภาษาไทยได้. */
  verb?: SentenceWord;
  /** The word right before it, whatever it is, and every word earlier in the sentence. */
  prev?: string;
  earlier: readonly string[];
}

function around(words: readonly SentenceWord[], at: number): Around {
  const side = (step: 1 | -1) => {
    const out: SentenceWord[] = [];
    // A space or a mark ends what's said together: Thai puts one between clauses, not between words.
    for (let i = at + step; i >= 0 && i < words.length; i += step) {
      if (isWord(words[i].text)) out.push(words[i]);
      // ๆ takes a space after it wherever it is: พูดช้าๆ ได้ไหม is one clause.
      else if (words[i].text.trim() || !words[i - 1]?.text.endsWith('ๆ')) break;
    }
    return out;
  };
  const before = side(-1);
  const clause = before.findIndex((w) => CLAUSE.has(w.text));
  const own = clause < 0 ? before : before.slice(0, clause);
  // บอกทางไปสถานี is telling, and เอาหนังสือไป taking: ไป and มา after another verb only say where to.
  const verbs = own.filter(isVerb);
  const verb = verbs.length > 1 && /^(ไป|มา)$/.test(verbs[0].text) ? verbs[1] : verbs[0];
  return { before: own, after: side(1), verb, prev: before[0]?.text, earlier: words.slice(0, at).map((w) => w.text) };
}

type Found = { key: string; says: string; also?: readonly string[] } | undefined;
type Rule = (a: Around) => Found;

const th = (s: string) => `**${s}**`;
/** Nothing after it but words that round the sentence off. */
const ends = (a: Around): boolean => !a.after.length || ENDINGS.has(a.after[0].text);
const asks = (a: Around): boolean => a.after[0]?.text === 'ไหม' || a.after[0]?.text === 'มั้ย';

/** What the other place would say, on a line of its own: only of something done, since "got to understand" isn't said. */
const other = (verb: SentenceWord, says: (english: string | undefined) => string): string => (VERBS.has(verb.text) && !STATES.has(verb.text) ? `\n\n${says(verbIn(verb))}` : '');
const quoted = (before: string, english: string | undefined) => `"${before}${english ? ` ${english}` : ''}"`;

const RULES: Readonly<Record<string, Rule>> = {
  ได้: (a) => {
    const [near, further] = a.before.map((w) => w.text);
    const next = a.after[0];
    const question = asks(a) ? ` ${th(next.text)} makes it a question.` : '';
    const also = asks(a) ? ['th.yes_no'] : [];
    if (near === 'ก็') return ends(a) ? { key: 'either', says: `${th('ก็ได้')} says that one is fine, or that any is.` } : undefined;
    if (near === 'ไม่') {
      if (further === 'ยัง') return { key: 'notyet', says: `After ${th('ยังไม่')}, it says something hasn't happened yet.` };
      if (next && isVerb(next)) return { key: 'didnt', says: `It's between ${th('ไม่')} and the verb ${th(next.text)}, so it says that didn't happen, or isn't so.${other(next, (e) => `After the verb, ${th(`${next.text}ไม่ได้`)} would be ${quoted("can't", e)}.`)}` };
      const { verb } = a;
      return verb && ends(a) ? { key: 'cant', says: `It comes after the verb ${th(verb.text)} and ${th('ไม่')}, so it means "can't".${question}${other(verb, (e) => `Before the verb, ${th(`ไม่ได้${verb.text}`)} would be ${quoted("didn't", e)}.`)}`, also } : undefined;
    }
    if (next && isVerb(next)) return a.before[0] && isVerb(a.before[0]) ? undefined : { key: 'got', says: `It comes before the verb ${th(next.text)}, so it says someone got to do it, or did.${other(next, (e) => `After the verb, ${th(`${next.text}ได้`)} would be ${quoted('can', e)}.`)}` };
    const { verb } = a;
    if (verb?.text === 'จำ') return { key: 'can', says: `${th('จำ')} with ${th('ได้')} after it means "remember".${question}`, also };
    // จับได้แล้ว is "have caught", and พูดได้แล้ว "can speak now".
    if (next?.text === 'แล้ว') return undefined;
    if (verb && (ends(a) || HOW_WELL.has(next.text))) return { key: 'can', says: `It comes after the verb ${th(verb.text)}, so it means "can".${question}${other(verb, (e) => `Before the verb, ${th(`ได้${verb.text}`)} would be ${quoted('got to', e)}.`)}`, also };
    if (ends(a)) {
      if (!a.before.length) return { key: 'yes', says: 'On its own, it says yes: it\'s possible, or it\'s all right.' };
      return a.before.every((w) => PEOPLE.has(w.text)) ? undefined : { key: 'can', says: `It comes at the end, after what's being done, so it means "can".${question}`, also };
    }
    // A thing after it and no verb in sight: it's the verb itself.
    return !a.verb && next.gloss && !isNumber(next.text) ? { key: 'get', says: `It comes before a thing, ${th(next.text)}, so it means "get".` } : undefined;
  },
  แล้ว: (a) => {
    const near = a.before[0]?.text;
    const next = a.after[0];
    if (near === 'ที่') return { key: 'last', says: `After a time, ${th('ที่แล้ว')} means "last".` };
    if (!a.before.length) return next && !ENDINGS.has(next.text) ? { key: 'and', says: 'It starts the sentence, so it joins it to what was said before: "and", or "then".' } : undefined;
    if (next && (next.text === 'ก็' || (isVerb(next) && a.verb))) return { key: 'then', says: 'It comes between two actions, so it means "and then".' };
    if (next && !ENDINGS.has(next.text)) return undefined;
    if (near && TIMES.has(near) && a.before.some((w) => w.text === 'มา')) return { key: 'for', says: `After ${th('มา')} and a length of time, it says how long something has gone on, up to now.` };
    if (a.before.some((w) => w.text === 'กี่')) return undefined;
    const not = a.before.findIndex((w) => w.text === 'ไม่');
    if (not >= 0 && a.before[not + 1]?.text !== 'ยัง') return { key: 'nomore', says: `It ends a sentence with ${th('ไม่')}, so it means "not anymore".` };
    return { key: 'done', says: "It ends the sentence, so it says this has already happened, or that it's so now and wasn't before." };
  },
  ให้: (a) => {
    const [near] = a.before;
    const [next] = a.after;
    const later = a.after.some((w) => isVerb(w));
    const toSomeone = !next || ENDINGS.has(next.text) || PEOPLE.has(next.text);
    if (near?.text === 'ทำ' && !toSomeone) return { key: 'make', says: `${th('ทำให้')} says what caused something: the cause comes before it, and the feeling or the result after.` };
    if (near?.text === 'ทำ' && next && a.after.length > 1 && !ENDINGS.has(a.after[1].text)) return { key: 'make', says: `${th('ทำให้')} says what caused something: the cause comes before it, and the feeling or the result after.` };
    if (near?.text === 'ขอ') return { key: 'wish', says: `After ${th('ขอ')}, it's a wish for someone, or a polite request.` };
    if (a.verb) return toSomeone && !later ? { key: 'for', says: `It comes after the verb ${th(a.verb.text)}, so it says who that's done for, or to.` } : undefined;
    if (!next || ends(a) || a.before.some((w) => !PEOPLE.has(w.text))) return undefined;
    if (PEOPLE.has(next.text) && later) return { key: 'let', says: 'Someone does something after it, so it means "let", or "have someone do it".' };
    return later ? undefined : { key: 'give', says: 'There\'s no other verb, so it\'s the verb itself: "give".' };
  },
  เป็น: (a) => {
    const next = a.after[0];
    if (ends(a)) return a.verb ? { key: 'skill', says: `It comes after the verb ${th(a.verb.text)}, so it means knowing how to.${asks(a) ? ` ${th(next.text)} makes it a question.` : ''}`, also: asks(a) ? ['th.yes_no'] : [] } : undefined;
    if (ILLNESS.has(next.text)) return { key: 'ill', says: `Before an illness, it means "have": ${th(`เป็น${next.text}`)}.` };
    return a.verb || NOT_A_NOUN.has(next.text) || isVerb(next) ? undefined : { key: 'is', says: `It comes before a noun, ${th(next.text)}, so it says what someone or something is.` };
  },
  ไหม: (a) => {
    const near = a.before[0]?.text;
    // คุณรู้ไหมว่า: what's asked about comes after it.
    if (!a.before.length || !(ends(a) || a.after[0].text === 'ว่า')) return undefined;
    if (near === 'ใช่') return { key: 'tag', says: `${th('ใช่ไหม')} checks something you think is true: "right?" To agree, say ${th('ใช่')}.` };
    if (near === 'กัน' && a.verb && !STATES.has(a.verb.text) && !a.before.some((w) => /^(คุณ|เขา|พวกเขา)$/.test(w.text))) return { key: 'shall', says: `After ${th('กัน')}, "together", it's an invitation: "shall we?"` };
    if (near === 'ได้') return { key: 'possible', says: `It makes it a yes or no question. To answer, say ${th('ได้')} or ${th('ไม่ได้')}.` };
    return { key: 'yesno', says: 'It ends the sentence and makes it a yes or no question. To answer, say the verb or the describing word again, with **ไม่** before it for no.' };
  },
  อยู่: (a) => {
    const next = a.after[0];
    const still = a.before.some((w) => w.text === 'ยัง');
    if (ends(a)) {
      if (still && a.before[0]?.text !== 'ยัง') return { key: 'still', says: `With ${th('ยัง')}, it says something is still so.` };
      return a.verb ? { key: 'ongoing', says: `It comes after the verb ${th(a.verb.text)}, so it says someone is in the middle of it.` } : undefined;
    }
    return a.verb || /^(กับ|ด้วยกัน|คนเดียว|กัน|ดี|ๆ|เฉยๆ)$/.test(next.text) || isVerb(next) ? undefined : { key: 'place', says: 'It comes before a place, so it says where someone or something is, or where someone lives.' };
  },
  ไป: (a) => {
    const [near] = a.before;
    const next = a.after[0];
    if (near && DESCRIBING.has(near.text) && ends(a)) return { key: 'too', says: `After a describing word, ${th(near.text)}, it means "too".` };
    if (a.verb && MOVING.has(a.verb.text) && !(next && isVerb(next))) return { key: 'away', says: `It comes after the verb ${th(a.verb.text)}, so it says which way: away from here.` };
    if (!mainVerb(a)) return undefined;
    return next && isVerb(next) ? { key: 'goand', says: `Before another verb, ${th(next.text)}, it says someone goes and does it.` } : { key: 'go', says: 'It\'s the verb itself: "go".' };
  },
  มา: (a) => {
    const next = a.after[0];
    if (next && isNumber(next.text) && (a.verb || a.after.some((w) => w.text === 'แล้ว'))) return { key: 'for', says: 'Before a length of time, it says how long something has gone on, up to now.' };
    if (a.verb && MOVING.has(a.verb.text) && !(next && isVerb(next))) return { key: 'here', says: `It comes after the verb ${th(a.verb.text)}, so it says which way: toward here.` };
    return mainVerb(a) && !(next && isVerb(next)) ? { key: 'come', says: 'It\'s the verb itself: "come".' } : undefined;
  },
  ที่: (a) => {
    const next = a.after[0];
    if (!next) return undefined;
    if (next.text === 'นี่' || next.text === 'นั่น') return { key: 'here', says: `${th(`ที่${next.text}`)} is a place: "${next.text === 'นี่' ? 'here' : 'there'}".` };
    if (a.prev && STAYING.has(a.prev) && !isVerb(next) && !PEOPLE.has(next.text)) return { key: 'at', says: `After ${th(a.prev)}, it comes before the place: "at" or "in".` };
    if (a.prev && NAMED.has(a.prev) && (isVerb(next) || next.text === 'ทำ' || (PEOPLE.has(next.text) && a.after.some((w) => isVerb(w) || w.text === 'อยู่')))) return { key: 'that', says: `It comes after ${th(a.prev)} and says which one: "that", "which" or "who".` };
    return isNumber(next.text) && next.text !== 'กี่' && (!a.after[1] || ENDINGS.has(a.after[1].text)) ? { key: 'nth', says: 'Before a number, it puts things in order: "second", "third".' } : undefined;
  },
  ยัง: (a) => {
    const next = a.after[0];
    if (a.prev === 'หรือ') return { key: 'yet', says: `${th('หรือยัง')} asks whether something has happened yet.` };
    if (next?.text === 'ไม่') return { key: 'notyet', says: `${th('ยังไม่')} before the verb means "not yet".` };
    if (ends(a)) return a.before.length ? undefined : { key: 'alone', says: 'On its own, it means "not yet".' };
    return { key: 'still', says: `Without ${th('ไม่')} after it, it means "still".` };
  },
  ก็: (a) => {
    const next = a.after[0]?.text;
    if (next === 'ได้' && (!a.after[1] || ENDINGS.has(a.after[1].text))) return { key: 'either', says: `${th('ก็ได้')} says that one is fine, or that any is.` };
    if (next === 'เลย') return { key: 'so', says: `${th('ก็เลย')} starts what came of it: "so".` };
    if (a.after.some((w) => w.text === 'เหมือนกัน')) return { key: 'also', says: `With ${th('เหมือนกัน')}, it means "too".` };
    if (a.earlier.includes('ถ้า') && !a.after.some((w) => w.text === 'ด้วย')) return { key: 'then', says: `After ${th('ถ้า')}, "if", it starts what happens then.` };
    return undefined;
  },
};

/** Whether nothing before it could make it part of another verb: it starts the clause, or follows who does it or a word such as จะ or ไม่. */
function mainVerb(a: Around): boolean {
  const near = a.before[0];
  return !a.verb && (!near || PEOPLE.has(near.text) || HELPERS.has(near.text));
}

/** A sentence's words with the glued ones apart, and where the tapped one's small word is among them. */
function split(sentence: readonly SentenceWord[], at: number): { words: SentenceWord[]; at: number } {
  const words: SentenceWord[] = [];
  let index = -1;
  sentence.forEach((w, i) => {
    const glued = GLUED[w.text];
    if (i === at) index = words.length + (glued ? glued.at : 0);
    if (glued) words.push(...glued.parts.map((text) => ({ text })));
    else words.push(w);
  });
  return { words, at: index };
}

/** What a small word tapped in a sentence does there, and the pages about it: undefined for a word that isn't one. */
export function hereIs(language: Language, sentence: readonly SentenceWord[], at: number): HereIs | undefined {
  if (!grammarBook(language)?.smallWords || !sentence[at]) return undefined;
  const { words, at: index } = split(sentence, at);
  const small = smallWord(language, words[index].text);
  if (!small) return undefined;
  const found = RULES[small.word]?.(around(words, index));
  const use = found && small.uses.find((u) => u.key === found.key);
  const ids = [...new Set([use?.page, ...small.pages, ...(found?.also ?? [])])];
  return { small, ...(use ? { use, says: found.says } : {}), pages: ids.flatMap((id) => (id ? bookPage(id) ?? [] : [])) };
}
