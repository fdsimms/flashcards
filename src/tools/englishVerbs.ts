/**
 * The English past participle of a verb phrase's first word, for a Sentence frames prompt that needs one ("Have you
 * eaten yet?"): the irregular verbs a learner meets, else the regular rules. A word that turns out wrong is
 * overridden with an `eng::` tag on its note (frames.ts), which is used in place of this.
 */
const IRREGULAR: Readonly<Record<string, string>> = {
  be: 'been', begin: 'begun', bring: 'brought', build: 'built', buy: 'bought', catch: 'caught', choose: 'chosen', come: 'come',
  do: 'done', draw: 'drawn', drink: 'drunk', drive: 'driven', eat: 'eaten', fall: 'fallen', feel: 'felt', find: 'found',
  forget: 'forgotten', get: 'got', give: 'given', go: 'gone', have: 'had', hear: 'heard', hold: 'held', keep: 'kept',
  know: 'known', leave: 'left', lose: 'lost', make: 'made', meet: 'met', pay: 'paid', put: 'put', read: 'read', ride: 'ridden',
  run: 'run', say: 'said', see: 'seen', sell: 'sold', send: 'sent', sit: 'sat', sleep: 'slept', speak: 'spoken', spend: 'spent',
  stand: 'stood', swim: 'swum', take: 'taken', teach: 'taught', tell: 'told', think: 'thought', throw: 'thrown',
  understand: 'understood', wake: 'woken', wear: 'worn', win: 'won', write: 'written', break: 'broken', cut: 'cut', hit: 'hit',
  let: 'let', set: 'set', shut: 'shut', sing: 'sung', steal: 'stolen', rise: 'risen', show: 'shown', lend: 'lent', lie: 'lain',
};

function participleOf(verb: string): string {
  const v = verb.toLowerCase();
  const irregular = IRREGULAR[v];
  if (irregular) return irregular;
  if (/e$/.test(v)) return `${v}d`;
  if (/[^aeiou]y$/.test(v)) return `${v.slice(0, -1)}ied`;
  // One short syllable ending in a single consonant doubles it: stop, plan, shop.
  if (v.length <= 4 && /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(v)) return `${v}${v.slice(-1)}ed`;
  return `${v}ed`;
}

/**
 * The simple past of the irregular verbs whose past is not their participle ("ate" beside "eaten"). Any other verb's
 * past is its participle: "bought", "slept", "opened".
 */
const PAST_IRREGULAR: Readonly<Record<string, string>> = {
  be: 'was', begin: 'began', choose: 'chose', come: 'came', do: 'did', draw: 'drew', drink: 'drank', drive: 'drove', eat: 'ate',
  fall: 'fell', forget: 'forgot', give: 'gave', go: 'went', know: 'knew', ride: 'rode', run: 'ran', see: 'saw', speak: 'spoke',
  swim: 'swam', take: 'took', throw: 'threw', wake: 'woke', wear: 'wore', write: 'wrote', break: 'broke', sing: 'sang',
  steal: 'stole', rise: 'rose', show: 'showed', lie: 'lay',
};

/** "eat" is "ate", "wake up" is "woke up", "open it" is "opened it": only the first word changes. */
export function simplePast(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  return first ? [PAST_IRREGULAR[first.toLowerCase()] ?? participleOf(first), ...rest].join(' ') : phrase;
}

/** "eat" is "eaten", "wake up" is "woken up", "open it" is "opened it": only the first word changes. */
export function pastParticiple(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  return first ? [participleOf(first), ...rest].join(' ') : phrase;
}

/** How a frame's English words the slot: as the note's meaning gives it, or put in another form to fit the sentence. */
export const ENGLISH_FORMS = ['participle', 'past', 'gerund', 'comparative', 'superlative'] as const;
export type EnglishForm = (typeof ENGLISH_FORMS)[number];

const GERUND_IRREGULAR: Readonly<Record<string, string>> = { be: 'being', die: 'dying', lie: 'lying', tie: 'tying', see: 'seeing', age: 'aging', begin: 'beginning', forget: 'forgetting', refer: 'referring', prefer: 'preferring', admit: 'admitting', permit: 'permitting' };

function gerundOf(verb: string): string {
  const v = verb.toLowerCase();
  const irregular = GERUND_IRREGULAR[v];
  if (irregular) return irregular;
  if (/(ee|ye|oe)$/.test(v)) return `${v}ing`;
  if (/[^aeiou]e$/.test(v)) return `${v.slice(0, -1)}ing`;
  if (v.length <= 4 && /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(v)) return `${v}${v.slice(-1)}ing`;
  return `${v}ing`;
}

/** "eat" is "eating", "make" is "making", "wait for" is "waiting for": only the first word changes. */
export function presentParticiple(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  return first ? [gerundOf(first), ...rest].join(' ') : phrase;
}

const COMPARATIVE_IRREGULAR: Readonly<Record<string, [string, string]>> = { good: ['better', 'best'], bad: ['worse', 'worst'], far: ['farther', 'farthest'], little: ['less', 'least'], many: ['more', 'most'], much: ['more', 'most'] };

/** A short word takes -er and -est; a long one takes "more" and "most". Two syllables take -er only when they end in -y, -le, -ow or -er. */
function gradeOf(word: string): [string, string] {
  const w = word.toLowerCase();
  const irregular = COMPARATIVE_IRREGULAR[w];
  if (irregular) return irregular;
  const syllables = (w.replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length;
  const short = syllables <= 1 || (syllables === 2 && /(y|le|ow|er)$/.test(w));
  if (!short) return [`more ${w}`, `most ${w}`];
  if (/e$/.test(w)) return [`${w}r`, `${w}st`];
  if (/[^aeiou]y$/.test(w)) return [`${w.slice(0, -1)}ier`, `${w.slice(0, -1)}iest`];
  if (w.length <= 4 && /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(w)) return [`${w}${w.slice(-1)}er`, `${w}${w.slice(-1)}est`];
  return [`${w}er`, `${w}est`];
}

/** "big" is "bigger" (or "biggest"), "expensive" is "more expensive". More than one word is "more" (or "most") before it all. */
export function graded(phrase: string, superlative: boolean): string {
  const text = phrase.trim();
  if (!text) return phrase;
  if (/\s/.test(text)) return `${superlative ? 'most' : 'more'} ${text}`;
  return gradeOf(text)[superlative ? 1 : 0];
}

/** `phrase` in `form`, or as it is when no form is asked. */
export function inFormOf(phrase: string, form: EnglishForm | undefined): string {
  switch (form) {
    case 'participle': return pastParticiple(phrase);
    case 'past': return simplePast(phrase);
    case 'gerund': return presentParticiple(phrase);
    case 'comparative': return graded(phrase, false);
    case 'superlative': return graded(phrase, true);
    default: return phrase;
  }
}
