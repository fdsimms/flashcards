import type { Aspect } from '../../core/aspectTags';
import type { Use } from '../grammarBook/types';

/** When each verb of a pair is used, on читать and прочитать: the grammar book's Two verbs for one. */
export const ASPECT_USES: readonly { verb: string; aspect: Aspect; uses: readonly Use[] }[] = [
  { verb: 'читать', aspect: 'imperfective', uses: [
    { what: 'It was going on for a while', text: 'Он весь вечер читал.', english: 'He was reading all evening.' },
    { what: 'It happens again and again', text: 'Она читает каждый день.', english: 'She reads every day.' },
    { what: "You're asking if it ever happened", text: 'Вы читали эту книгу?', english: 'Have you read this book?' },
    { what: "You're telling someone not to", text: 'Не читай мои письма!', english: "Don't read my letters!" },
    { what: 'After a word for starting or stopping', text: 'Он начал читать.', english: 'He started reading.' },
  ] },
  { verb: 'прочитать', aspect: 'perfective', uses: [
    { what: 'It was done, to the end', text: 'Она прочитала книгу за два дня.', english: 'She read the book in two days.' },
    { what: 'It will be done', text: 'Я прочитаю её завтра.', english: "I'll read it tomorrow." },
    { what: 'One thing, then the next', text: 'Он прочитал письмо и позвонил маме.', english: 'He read the letter and called his mom.' },
  ] },
];

/** What the page says of them, as text, for Ask Claude about this. */
export const aspectUsesText = (): string => ASPECT_USES.map((v) => [`${v.verb} (${v.aspect}):`, ...v.uses.map((u) => `${u.what}: ${u.text} ${u.english}`)].join('\n')).join('\n\n');
