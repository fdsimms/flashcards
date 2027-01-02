// Just talk (docs/read-and-listen/architecture.md, Just talk): an open conversation in Situations with
// a friend, one per language, who remembers what the learner told them. The friend is fixed here, so
// the card can name them before the call starts and their voice stays the same from call to call.
// What they remember is kept on this phone only (justTalkStorage.ts) and sent with each turn of a
// call; the feedback at its end says what to add. Pure, so it's tested.
import type { Language, SituationRoles } from './api';

export interface Friend {
  name: string;
  /** As it's spelled in the language, where that's different. */
  spelled?: string;
  /** For the voice, and for Thai's polite words. */
  gender: 'male' | 'female';
}

export const FRIENDS: Record<Language, Friend> = {
  th: { name: 'Mali', spelled: 'มะลิ', gender: 'female' },
  es: { name: 'Diego', gender: 'male' },
  fr: { name: 'Camille', gender: 'female' },
  de: { name: 'Jonas', gender: 'male' },
  el: { name: 'Eleni', spelled: 'Ελένη', gender: 'female' },
  en: { name: 'Sam', gender: 'male' },
  ja: { name: 'Yuki', spelled: 'ゆき', gender: 'female' },
  nb: { name: 'Lars', gender: 'male' },
  pl: { name: 'Kasia', gender: 'female' },
  ru: { name: 'Dima', spelled: 'Дима', gender: 'male' },
};

/** The parts a Just talk call sends from its first turn, so the server never picks a name of its own. */
export function friendRoles(language: Language): SituationRoles {
  const f = FRIENDS[language];
  return { you: 'a friend', them: 'a friend', name: f.name, gender: f.gender };
}

/** What a call is called on its screen and in its feedback. */
export function friendScene(language: Language): string {
  return `Catching up with ${FRIENDS[language].name}`;
}

/** The most things remembered per language (the server's `MAX_MEMORY`); the oldest go first. */
export const MEMORY_MAX = 20;
/** The longest one (the server's `MAX_MEMORY_LINE`). */
export const MEMORY_LINE_MAX = 200;

export interface Remembered {
  language: Language;
  /** A sentence to the learner: "You spent last weekend in Kraków." */
  text: string;
  /** When it was remembered, epoch ms. */
  at: number;
}

export interface Memory {
  /** Whether calls remember anything (on by default): off, nothing is sent and nothing added. */
  on: boolean;
  notes: Remembered[];
}

export const EMPTY_MEMORY: Memory = { on: true, notes: [] };

const tidy = (text: string) => text.replace(/\s+/g, ' ').trim();
const key = (text: string) => tidy(text).toLocaleLowerCase();

/** The memory as saved, or an empty one: anything unreadable in it is left out. */
export function parseMemory(raw: unknown): Memory {
  if (!raw || typeof raw !== 'object') return EMPTY_MEMORY;
  const r = raw as { on?: unknown; notes?: unknown };
  const notes = (Array.isArray(r.notes) ? r.notes : []).filter((n): n is Remembered =>
    !!n && typeof n === 'object' && typeof n.language === 'string' && typeof n.text === 'string' && !!tidy(n.text) && typeof n.at === 'number');
  return { on: typeof r.on === 'boolean' ? r.on : true, notes };
}

/** What the friend for `language` remembers, newest first. */
export function rememberedFor(memory: Memory, language: Language): Remembered[] {
  return memory.notes.filter((n) => n.language === language).sort((a, b) => b.at - a.at);
}

/** What a call sends: nothing while remembering is off. */
export function memorySent(memory: Memory, language: Language): string[] {
  return memory.on ? rememberedFor(memory, language).slice(0, MEMORY_MAX).map((n) => tidy(n.text).slice(0, MEMORY_LINE_MAX)) : [];
}

/** The memory with what a call's feedback said to remember: none twice, none too long, at most `MEMORY_MAX` a language (the oldest go). Unchanged while off. */
export function withRemembered(memory: Memory, language: Language, texts: readonly string[], now: number): Memory {
  if (!memory.on) return memory;
  const seen = new Set(rememberedFor(memory, language).map((n) => key(n.text)));
  const added: Remembered[] = [];
  for (const t of texts) {
    const text = tidy(t);
    if (!text || text.length > MEMORY_LINE_MAX || seen.has(key(text))) continue;
    seen.add(key(text));
    added.push({ language, text, at: now });
  }
  if (!added.length) return memory;
  const kept = [...added, ...rememberedFor(memory, language)].slice(0, MEMORY_MAX);
  return { ...memory, notes: [...memory.notes.filter((n) => n.language !== language), ...kept] };
}

/** The memory without one thing the friend for `language` remembered. */
export function forget(memory: Memory, language: Language, text: string): Memory {
  return { ...memory, notes: memory.notes.filter((n) => n.language !== language || key(n.text) !== key(text)) };
}

/** The memory with nothing remembered, for one language or, with none given, every one. */
export function forgetAll(memory: Memory, language?: Language): Memory {
  return { ...memory, notes: language ? memory.notes.filter((n) => n.language !== language) : [] };
}
