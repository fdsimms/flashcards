/**
 * Where Polish puts się (and sobie). A verb's note gives it last, "uczyć się", which is right when the verb opens the sentence, but once
 * anything comes before the verb it moves in front of it: "Chcę się uczyć", "On już się nauczył", "On będzie się uczyć". Left at the end
 * it's understood and sounds unfinished. So a pattern is written with one gap, and this puts się where it goes. Pure, so it's tested.
 */
export interface Parts { before: string; slot: string; after: string }

/** The verb, its się or sobie, and what is said after them (uczyć się polskiego). */
const REFLEXIVE = /^(\S+) (się|sobie)(?= |$)/;

export function polishOrder({ before, slot, after }: Parts): Parts {
  const [, verb, self] = REFLEXIVE.exec(slot) ?? [];
  // A command keeps it (Nie bój się!, Ucz się, proszę), since nothing is before it but nie. Words after the verb leave it in the middle already (On uczył się cały dzień).
  if (!self || !/\p{L} $/u.test(before) || /^nie $/i.test(before) || /^ \p{L}/u.test(after)) return { before, slot, after };
  const rest = slot.slice(verb.length + 1 + self.length);
  // Nie stays with the verb, so się goes before both: Proszę się nie bać.
  const negated = /(?<= )nie $/.exec(before);
  return negated
    ? { before: `${before.slice(0, negated.index)}${self} nie `, slot: `${verb}${rest}`, after }
    : { before, slot: `${self} ${verb}${rest}`, after };
}
