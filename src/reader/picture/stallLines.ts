// What to say about a thing pointed at on a stall (stalls.ts), in each language: what "What can I say?" shows and plays. The
// thing is pointed at, so every line says "this" and none its name, which is the seller's to say back and the learner's to
// hear. Pure, so it's tested.
import type { Language } from '../api';
import type { Particle } from '../lessons';
import { isWrong, type AtStall, type Sale } from './selling';
import { WARE_IDS, WARES, type Ask, type WareId } from './stalls';

export interface SayLine {
  line: string;
  english: string;
}

type Kind = 'have' | 'called' | 'cost' | Ask | 'hasChili' | 'noChili';

const shirt = (id: WareId) => WARES[id].thing === 'shirt';
/** The word for "this" that goes with what the thing is called in the language, though its name isn't said. */
const by = (words: { shirt?: string; hat?: string; shoes?: string; bag?: string; mangoes?: string; bananas?: string; limes?: string; other: string }) => (id: WareId): string =>
  (shirt(id) ? words.shirt : words[id as Exclude<keyof typeof words, 'shirt' | 'other'>]) ?? words.other;
const many = (id: WareId, one: string, more: string) => (WARES[id].many ? more : one);

const ENGLISH: Record<Kind, (id: WareId) => string> = {
  have: (id) => many(id, "I'll have this.", "I'll have these."),
  called: (id) => many(id, "What's this called?", 'What are these called?'),
  cost: (id) => many(id, 'How much is this?', 'How much are these?'),
  inside: () => "What's in this?",
  colors: () => 'Do you have other colors?',
  bigger: () => 'Do you have a bigger one?',
  lower: () => 'Could you lower the price?',
  tryOn: (id) => many(id, 'Can I try it on?', 'Can I try them on?'),
  sizes: () => 'What sizes do you have?',
  sweet: () => 'Are these sweet?',
  ripe: () => 'Are these ripe yet?',
  sour: () => 'Are these sour?',
  hasChili: () => "This has chili in it. I don't want chili.",
  noChili: () => "This doesn't have chili in it. I'd like chili.",
};

type Said = Record<Kind, string | ((id: WareId) => string)>;

const TH = by({ shirt: 'ตัวนี้', hat: 'ใบนี้', bag: 'ใบนี้', shoes: 'คู่นี้', other: 'อันนี้' });
/** Thai, with each line's polite ending: `!` a statement's, `?` a question's. */
const THAI: Said = {
  have: (id) => `เอา${TH(id)}!`,
  called: (id) => `${TH(id)}เรียกว่าอะไร?`,
  cost: (id) => `${TH(id)}เท่าไหร่?`,
  inside: 'อันนี้ใส่อะไรบ้าง?',
  colors: 'มีสีอื่นไหม?',
  bigger: 'มีใหญ่กว่านี้ไหม?',
  lower: 'ลดได้ไหม?',
  tryOn: 'ลองใส่ได้ไหม?',
  sizes: 'มีเบอร์อะไรบ้าง?',
  sweet: 'อันนี้หวานไหม?',
  ripe: 'อันนี้สุกแล้วหรือยัง?',
  sour: 'อันนี้เปรี้ยวไหม?',
  hasChili: 'อันนี้มีพริก! ไม่เอาพริก!',
  noChili: 'อันนี้ไม่มีพริก! ขอใส่พริก!',
};

const ES = by({ shirt: 'esta', hat: 'este', bag: 'esta', shoes: 'estos', mangoes: 'estos', bananas: 'estos', limes: 'estas', other: 'esto' });
const DE = by({ hat: 'den', bag: 'die', shoes: 'die', mangoes: 'die', bananas: 'die', limes: 'die', other: 'das' });
const FR = by({ shirt: 'celle-ci', hat: 'celui-ci', bag: 'celui-ci', shoes: 'celles-ci', mangoes: 'celles-ci', bananas: 'celles-ci', limes: 'ceux-ci', other: 'ça' });
const RU = by({ shirt: 'эту', hat: 'эту', bag: 'этот', shoes: 'эти', mangoes: 'эти', bananas: 'эти', limes: 'эти', other: 'это' });
const EL = by({ bag: 'αυτή', shoes: 'αυτά', mangoes: 'αυτά', bananas: 'αυτές', limes: 'αυτά', other: 'αυτό' });
const PL = by({ shirt: 'tę', hat: 'ten', bag: 'tę', shoes: 'te', mangoes: 'te', bananas: 'te', limes: 'te', other: 'to' });
const NB = by({ shirt: 'denne', hat: 'denne', bag: 'denne', shoes: 'disse', mangoes: 'disse', bananas: 'disse', limes: 'disse', other: 'dette' });

const SAID: Record<Exclude<Language, 'en'>, Said> = {
  th: THAI,
  es: {
    have: (id) => `Quiero ${ES(id)}, por favor.`, called: '¿Cómo se llama esto?', cost: (id) => many(id, `¿Cuánto cuesta ${ES(id)}?`, `¿Cuánto cuestan ${ES(id)}?`),
    inside: '¿Qué lleva esto?', colors: '¿Tiene otros colores?', bigger: '¿Tiene una más grande?', lower: '¿Me lo puede dejar más barato?', tryOn: (id) => many(id, '¿Me lo puedo probar?', '¿Me los puedo probar?'), sizes: '¿Qué tallas tiene?',
    sweet: '¿Están dulces?', ripe: '¿Ya están maduros?', sour: '¿Son ácidas?', hasChili: 'Esto lleva chile. No quiero chile.', noChili: 'Esto no lleva chile. Quiero chile, por favor.',
  },
  de: {
    have: (id) => `Ich nehme ${DE(id)} hier, bitte.`, called: 'Wie heißt das?', cost: (id) => many(id, 'Was kostet das hier?', 'Was kosten die hier?'),
    inside: 'Was ist da drin?', colors: 'Haben Sie das auch in anderen Farben?', bigger: 'Haben Sie das auch größer?', lower: 'Geht das auch etwas günstiger?', tryOn: (id) => many(id, 'Kann ich den anprobieren?', 'Kann ich die anprobieren?'), sizes: 'Welche Größen haben Sie?',
    sweet: 'Sind die süß?', ripe: 'Sind die schon reif?', sour: 'Sind die sauer?', hasChili: 'Da ist Chili drin. Ich möchte es ohne Chili.', noChili: 'Da ist kein Chili drin. Ich möchte es mit Chili.',
  },
  fr: {
    have: (id) => `Je vais prendre ${FR(id)}, s’il vous plaît.`, called: 'Comment ça s’appelle ?', cost: 'Ça coûte combien ?',
    inside: 'Qu’est-ce qu’il y a dedans ?', colors: 'Vous l’avez dans d’autres couleurs ?', bigger: 'Vous l’avez en plus grand ?', lower: 'Vous pouvez baisser un peu le prix ?', tryOn: (id) => many(id, 'Je peux l’essayer ?', 'Je peux les essayer ?'), sizes: 'Vous avez quelles pointures ?',
    sweet: 'Elles sont sucrées ?', ripe: 'Elles sont déjà mûres ?', sour: 'Ils sont acides ?', hasChili: 'Il y a du piment dedans. Je n’en veux pas.', noChili: 'Il n’y a pas de piment dedans. J’en voudrais.',
  },
  ru: {
    have: (id) => `Я возьму ${RU(id)}, пожалуйста.`, called: 'Как это называется?', cost: 'Сколько это стоит?',
    inside: 'Из чего это?', colors: 'Есть другие цвета?', bigger: 'Есть размер побольше?', lower: 'Можно подешевле?', tryOn: 'Можно примерить?', sizes: 'Какие есть размеры?',
    sweet: 'Они сладкие?', ripe: 'Они уже спелые?', sour: 'Они кислые?', hasChili: 'Здесь есть чили. Мне без чили, пожалуйста.', noChili: 'Здесь нет чили. Мне с чили, пожалуйста.',
  },
  el: {
    have: (id) => `Θα πάρω ${EL(id)}, παρακαλώ.`, called: 'Πώς το λένε αυτό;', cost: (id) => many(id, `Πόσο κάνει ${EL(id)};`, `Πόσο κάνουν ${EL(id)};`),
    inside: 'Τι έχει μέσα;', colors: 'Υπάρχει σε άλλα χρώματα;', bigger: 'Υπάρχει σε μεγαλύτερο μέγεθος;', lower: 'Μπορείτε να μου κάνετε καλύτερη τιμή;', tryOn: (id) => many(id, 'Μπορώ να το δοκιμάσω;', 'Μπορώ να τα δοκιμάσω;'), sizes: 'Τι νούμερα έχετε;',
    sweet: 'Είναι γλυκά;', ripe: 'Είναι ώριμες;', sour: 'Είναι ξινά;', hasChili: 'Αυτό έχει τσίλι. Δεν θέλω τσίλι.', noChili: 'Αυτό δεν έχει τσίλι. Θα ήθελα τσίλι.',
  },
  pl: {
    have: (id) => `Poproszę ${PL(id)}.`, called: 'Jak to się nazywa?', cost: 'Ile to kosztuje?',
    inside: 'Co w tym jest?', colors: 'Są inne kolory?', bigger: 'Jest większy rozmiar?', lower: 'Może być trochę taniej?', tryOn: 'Mogę przymierzyć?', sizes: 'Jakie są rozmiary?',
    sweet: 'Są słodkie?', ripe: 'Są już dojrzałe?', sour: 'Są kwaśne?', hasChili: 'Tu jest chili. Poproszę bez chili.', noChili: 'Tu nie ma chili. Poproszę z chili.',
  },
  nb: {
    have: (id) => `Jeg tar ${NB(id)}, takk.`, called: 'Hva heter dette?', cost: (id) => `Hva koster ${NB(id)}?`,
    inside: 'Hva er det i dette?', colors: 'Har du andre farger?', bigger: 'Har du en større?', lower: 'Kan du gå litt ned i pris?', tryOn: (id) => many(id, 'Kan jeg prøve den?', 'Kan jeg prøve dem?'), sizes: 'Hvilke størrelser har du?',
    sweet: 'Er de søte?', ripe: 'Er de modne?', sour: 'Er de sure?', hasChili: 'Det er chili i denne. Jeg vil ikke ha chili.', noChili: 'Det er ikke chili i denne. Jeg vil gjerne ha chili.',
  },
  ja: {
    have: 'これをください。', called: 'これは何と言いますか。', cost: 'これはいくらですか。',
    inside: 'これには何が入っていますか。', colors: 'ほかの色はありますか。', bigger: 'もっと大きいのはありますか。', lower: '少し安くなりますか。', tryOn: (id) => (id === 'hat' ? 'かぶってみてもいいですか。' : 'はいてみてもいいですか。'), sizes: 'どんなサイズがありますか。',
    sweet: 'これは甘いですか。', ripe: 'これはもう熟していますか。', sour: 'これはすっぱいですか。', hasChili: '唐辛子が入っています。唐辛子はいりません。', noChili: '唐辛子が入っていません。唐辛子を入れてください。',
  },
};

/** A Thai line with its polite ending in place of each mark: `!` a statement's, `?` a question's. */
export const polite = (line: string, particle: Particle) => line.replaceAll('!', particle === 'kha' ? 'ค่ะ' : 'ครับ').replaceAll('?', particle === 'kha' ? 'คะ' : 'ครับ');

/** "What's this called?", of anything at all: at the bar too. */
export const calledThis = (language: Language, particle: Particle): SayLine => sayIn(language, 'called', WARE_IDS[0]!, particle);

function sayIn(language: Language, kind: Kind, id: WareId, particle: Particle): SayLine {
  const english = ENGLISH[kind](id);
  if (language === 'en') return { line: english, english };
  const said = SAID[language][kind], line = typeof said === 'string' ? said : said(id);
  return { line: language === 'th' ? polite(line, particle) : line, english };
}

/** What there is to say about a thing pointed at: that it's wrong first, where it is, or that you'll have it, then what to ask. */
export function whatToSay(language: Language, seen: AtStall, sale: Sale, particle: Particle): SayLine[] {
  const { kept, asks } = WARES[seen.ware];
  const kinds: Kind[] = seen.served
    ? [...(isWrong(sale, seen) ? [sale.slip?.wanted ? 'noChili' as const : 'hasChili' as const] : []), 'called', 'cost']
    : [...(kept ? [] : ['have' as const]), 'called', 'cost', ...asks];
  return kinds.map((k) => sayIn(language, k, seen.ware, particle));
}
