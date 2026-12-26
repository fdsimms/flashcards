/**
 * German's word order around a frame's gap. A verb's note gives it in the order of a plain sentence: "stehe auf", "ziehe mich an",
 * "gehe ins Bett". What a sentence has besides can go between those parts ("Ich stehe früh auf", "Stehst du früh auf?"), and after
 * weil, dass or wenn the verb goes last and is whole again ("während ich mich anzog"). Zu goes inside a verb that splits ("um
 * aufzustehen"), and a reflexive's pronoun goes before nicht and gern ("Ich möchte mich nicht ausruhen"). So a pattern is written with one
 * gap ("Ich _ früh"), and this puts the parts where they go. Pure, so it's tested.
 */
export interface Parts { before: string; slot: string; after: string }

/** What says how a verb is taken apart: its infinitive as the note has it, whether the gap holds a form that goes with a person, and its ich form when the note gives one. */
export interface GermanVerb { infinitive: string; finite: boolean; ich?: string }

const PRONOUN = /^(?:mich|dich|sich|uns|euch|mir|dir)$/;
/** The words a clause opens with that send its verb to the end. "Wie man" is the start of a question inside a sentence. */
const VERB_LAST = /^\s*(?:weil|dass|wenn|während|obwohl|ob|als|damit|bevor|nachdem|bis|seit|wie man)\s/i;
/** A subject that follows its verb. */
const SUBJECT = /^(?:ich|du|er|sie|wir|ihr|man)$/i;
/** Words a pronoun goes before. */
const BEFORE_ADVERBS = /((?:(?:nicht|gern|gerade|schon|noch|auch|nie) )+)$/;

/** The first parts that come off a verb. Über, unter, durch and wieder mostly stay on (übersetzen, wiederholen), so a verb that splits there is known only from its note's forms. */
const SPLITS = /^(?:ab|an|auf|aus|bei|ein|fern|fest|fort|frei|heim|heraus|herein|herum|herunter|her|hinaus|hinein|hinunter|hinauf|hinzu|hin|hoch|kennen|los|mit|nach|nieder|statt|teil|um|vorbei|vor|weg|weiter|zurück|zusammen|dazu|zu)(?=\p{L}{4,})/u;
/** Verbs that only look as if they split. */
const WHOLE = /^(?:antworten|abonnieren|angeln|ankern|einigen|herrschen|hindern|umarmen|umgeben|zucken|zuckern|zupfen|festigen)$/;

/** The part of an infinitive that comes off ("auf" of aufstehen), or nothing where it stays in one piece. */
function firstPart(verb: string, ich: string | undefined): string {
  const words = ich?.split(' ') ?? [];
  const last = words[words.length - 1] ?? '';
  if (words.length > 1 && verb.startsWith(last) && verb !== last) return last;
  // The ich form in one word, starting as the verb does (antworte), says that it stays whole.
  const looks = WHOLE.test(verb) ? '' : SPLITS.exec(verb)?.[0] ?? '';
  return looks && words.length === 1 && /^\p{L}+$/u.test(last) && last.startsWith(looks) ? '' : looks;
}

/** The infinitive with zu: "zu kochen", "aufzustehen", "ins Bett zu gehen", "mich auszuruhen". */
function withZu(slot: string, ich: string | undefined): string {
  const words = slot.split(' ');
  const verb = words.pop()!;
  const off = firstPart(verb, ich);
  return [...words, off ? `${off}zu${verb.slice(off.length)}` : `zu ${verb}`].join(' ');
}

/** A sentence's three parts with the verb's own parts where German puts them. */
export function germanOrder({ before, slot, after }: Parts, verb: GermanVerb): Parts {
  if (!verb.finite) {
    if (/(?:^|\s)zu $/.test(before)) return { before: before.replace(/zu $/, ''), slot: withZu(slot, verb.ich), after };
    const [pronoun, ...rest] = slot.split(' ');
    const adverbs = BEFORE_ADVERBS.exec(before)?.[0];
    if (!adverbs || !rest.length || !PRONOUN.test(pronoun)) return { before, slot, after };
    return { before: `${before.slice(0, -adverbs.length)}${pronoun} ${adverbs}`, slot: rest.join(' '), after };
  }
  const [finite, ...others] = slot.split(' ');
  if (!others.length) return { before, slot, after };
  const pronoun = PRONOUN.test(others[0]) ? others.splice(0, 1) : [];
  if (VERB_LAST.test(before.split(/[,.;:!?]/).at(-1)!)) {
    const infinitive = verb.infinitive.split(' ').at(-1)!;
    const off = others.at(-1);
    const whole = off && infinitive !== off && infinitive.startsWith(off) ? [...others.slice(0, -1), `${off}${finite}`] : [...others, finite];
    return { before, slot: [...pronoun, ...whole].join(' '), after };
  }
  const [, said, end] = /^([^,.;:!?]*)(.*)$/s.exec(after)!;
  const between = said.split(' ').filter(Boolean);
  const opens = [...(SUBJECT.test(between[0] ?? '') ? between.splice(0, 1) : []), ...(between[0] === 'es' ? between.splice(0, 1) : [])];
  return { before, slot: finite, after: `${[...opens, ...pronoun, ...between, ...others].map((w) => ` ${w}`).join('')}${end}` };
}
