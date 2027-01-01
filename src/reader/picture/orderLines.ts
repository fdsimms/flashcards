// What to say about something on the bar's menu or table (menu.ts, orders.ts), in each language: what "What can I say?" shows
// and plays there. It's pointed at, so a line says "this" and never its name, as at the stalls (stallLines.ts). Pure, so
// it's tested.
import type { Language } from '../api';
import type { Particle } from '../lessons';
import type { FoodId } from './foods';
import { wrongOn, owes, type Tab } from './orders';
import { calledThis, polite, type SayLine } from './stallLines';

type Kind = 'have' | 'wrong' | 'check';
const ENGLISH: Record<Kind, string> = { have: "I'll have this, please.", wrong: "This isn't what I ordered.", check: 'Could we get the check, please?' };

/** Whoever says them, man or woman: "I ordered" would say which in Russian and Polish. Thai's `!` is a polite ending (`polite`). */
const SAID: Record<Exclude<Language, 'en'>, Record<Kind, string>> = {
  th: { have: 'ขออันนี้!', wrong: 'อันนี้ไม่ได้สั่ง!', check: 'เช็คบิลด้วย!' },
  es: { have: 'Para mí esto, por favor.', wrong: 'Esto no es lo que pedí.', check: 'La cuenta, por favor.' },
  de: { have: 'Ich nehme das hier, bitte.', wrong: 'Das habe ich nicht bestellt.', check: 'Die Rechnung, bitte.' },
  fr: { have: 'Je vais prendre ça, s’il vous plaît.', wrong: 'Ce n’est pas ce que j’ai commandé.', check: 'L’addition, s’il vous plaît.' },
  ru: { have: 'Мне вот это, пожалуйста.', wrong: 'Это не мой заказ.', check: 'Можно счёт, пожалуйста?' },
  el: { have: 'Θα πάρω αυτό, παρακαλώ.', wrong: 'Δεν παρήγγειλα αυτό.', check: 'Τον λογαριασμό, παρακαλώ.' },
  pl: { have: 'Poproszę to.', wrong: 'To nie moje zamówienie.', check: 'Poproszę rachunek.' },
  nb: { have: 'Jeg tar dette, takk.', wrong: 'Det var ikke dette jeg bestilte.', check: 'Kan vi få regningen?' },
  ja: { have: 'これをお願いします。', wrong: '注文したものと違います。', check: 'お会計をお願いします。' },
};

const sayIn = (language: Language, kind: Kind, particle: Particle): SayLine => {
  const english = ENGLISH[kind], line = language === 'en' ? english : SAID[language][kind];
  return { line: language === 'th' ? polite(line, particle) : line, english };
};

/** How to ask for what's been had. */
export const checkLine = (language: Language, particle: Particle): SayLine => sayIn(language, 'check', particle);

/** What can be said about `id`. On the menu it can be ordered; on the table it may not be what was, and both can be asked the name of. */
export function foodLines(language: Language, id: FoodId, tab: Tab, where: 'menu' | 'table', particle: Particle): SayLine[] {
  const called = calledThis(language, particle);
  if (where === 'menu') return [sayIn(language, 'have', particle), called];
  return [...(wrongOn(tab)?.id === id ? [sayIn(language, 'wrong', particle)] : []), called, ...(owes(tab) ? [checkLine(language, particle)] : [])];
}
