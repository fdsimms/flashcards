// What to say about something on the bar's menu or table (menu.ts, orders.ts), in each language: what "What can I say?" shows
// and plays there. It's pointed at, so a line says "this" and never its name, as at the stalls (stallLines.ts). Pure, so
// it's tested.
import type { Language } from '../api';
import type { Particle } from '../lessons';
import type { FoodId } from './foods';
import { wrongOn, owes, type Guest, type Tab } from './orders';
import { calledThis, polite, type SayLine } from './stallLines';

type Kind = 'have' | 'wrong' | 'check' | 'again' | 'same' | 'good';
const ENGLISH: Record<Kind, string> = {
  have: "I'll have this, please.", wrong: "This isn't what I ordered.", check: 'Could we get the check, please?', again: 'The same again, please.', same: "I'll have the same, please.", good: 'Is that good?',
};

/** Whoever says them, man or woman: "I ordered" would say which in Russian and Polish. Thai's `!` is a polite ending (`polite`). */
const SAID: Record<Exclude<Language, 'en'>, Record<Kind, string>> = {
  th: { have: 'ขออันนี้!', wrong: 'อันนี้ไม่ได้สั่ง!', check: 'เช็คบิลด้วย!', again: 'ขออีกแก้ว!', same: 'ขอแบบนี้ด้วย!', good: 'อร่อยไหม?' },
  es: { have: 'Para mí esto, por favor.', wrong: 'Esto no es lo que pedí.', check: 'La cuenta, por favor.', again: 'Otra vez lo mismo, por favor.', same: 'Para mí lo mismo, por favor.', good: '¿Qué tal está?' },
  de: { have: 'Ich nehme das hier, bitte.', wrong: 'Das habe ich nicht bestellt.', check: 'Die Rechnung, bitte.', again: 'Noch mal das Gleiche, bitte.', same: 'Für mich bitte das Gleiche.', good: 'Schmeckt das?' },
  fr: { have: 'Je vais prendre ça, s’il vous plaît.', wrong: 'Ce n’est pas ce que j’ai commandé.', check: 'L’addition, s’il vous plaît.', again: 'La même chose, s’il vous plaît.', same: 'Je vais prendre la même chose, s’il vous plaît.', good: 'C’est bon ?' },
  ru: { have: 'Мне вот это, пожалуйста.', wrong: 'Это не мой заказ.', check: 'Можно счёт, пожалуйста?', again: 'Ещё раз то же самое, пожалуйста.', same: 'Мне то же самое, пожалуйста.', good: 'Это вкусно?' },
  el: { have: 'Θα πάρω αυτό, παρακαλώ.', wrong: 'Δεν παρήγγειλα αυτό.', check: 'Τον λογαριασμό, παρακαλώ.', again: 'Πάλι το ίδιο, παρακαλώ.', same: 'Θα πάρω το ίδιο, παρακαλώ.', good: 'Είναι ωραίο;' },
  pl: { have: 'Poproszę to.', wrong: 'To nie moje zamówienie.', check: 'Poproszę rachunek.', again: 'Jeszcze raz to samo, poproszę.', same: 'Dla mnie to samo, poproszę.', good: 'Czy to jest dobre?' },
  nb: { have: 'Jeg tar dette, takk.', wrong: 'Det var ikke dette jeg bestilte.', check: 'Kan vi få regningen?', again: 'Det samme igjen, takk.', same: 'Jeg tar det samme, takk.', good: 'Er det godt?' },
  ja: { have: 'これをお願いします。', wrong: '注文したものと違います。', check: 'お会計をお願いします。', again: 'これをもう一杯お願いします。', same: '同じものをお願いします。', good: 'それ、おいしいですか。' },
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

/** What can be said about somebody's glass: another of your own, or the same as theirs and whether it's good, and what it's called. Nothing more is ordered once they've paid. */
export function glassLines(language: Language, whose: Guest, tab: Tab, particle: Particle): SayLine[] {
  const say = (kind: Kind) => sayIn(language, kind, particle), called = calledThis(language, particle), order = !tab.billed;
  return whose === 'learner' ? [...(order ? [say('again')] : []), called, ...(owes(tab) ? [say('check')] : [])] : [say('good'), ...(order ? [say('same')] : []), called];
}
