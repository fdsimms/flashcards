/**
 * The English past participle of a verb phrase's first word, for a Sentence frames prompt that needs one ("Have you
 * eaten yet?"): the irregular verbs a learner meets, else the regular rules. A word that turns out wrong is
 * overridden with an `eng::` tag on its note (frames.ts), which is used in place of this.
 */
const IRREGULAR: Readonly<Record<string, string>> = {
  be: 'been', begin: 'begun', bring: 'brought', build: 'built', buy: 'bought', catch: 'caught', choose: 'chosen', come: 'come',
  do: 'done', draw: 'drawn', drink: 'drunk', drive: 'driven', eat: 'eaten', fall: 'fallen', feel: 'felt', find: 'found',
  forget: 'forgotten', get: 'gotten', give: 'given', go: 'gone', have: 'had', hear: 'heard', hold: 'held', keep: 'kept',
  know: 'known', leave: 'left', lose: 'lost', make: 'made', meet: 'met', pay: 'paid', put: 'put', read: 'read', ride: 'ridden',
  run: 'run', say: 'said', see: 'seen', sell: 'sold', send: 'sent', sit: 'sat', sleep: 'slept', speak: 'spoken', spend: 'spent',
  stand: 'stood', swim: 'swum', take: 'taken', teach: 'taught', tell: 'told', think: 'thought', throw: 'thrown',
  understand: 'understood', wake: 'woken', wear: 'worn', win: 'won', write: 'written', break: 'broken', cut: 'cut', hit: 'hit',
  let: 'let', set: 'set', shut: 'shut', sing: 'sung', steal: 'stolen', rise: 'risen', show: 'shown', lend: 'lent', lie: 'lain',
  bend: 'bent', bite: 'bitten', bleed: 'bled', blow: 'blown', burst: 'burst', cost: 'cost', deal: 'dealt', dig: 'dug', feed: 'fed',
  fight: 'fought', fly: 'flown', forgive: 'forgiven', freeze: 'frozen', grow: 'grown', hang: 'hung', hide: 'hidden', hurt: 'hurt',
  lay: 'laid', lead: 'led', light: 'lit', mean: 'meant', quit: 'quit', ring: 'rung', seek: 'sought', shake: 'shaken', shine: 'shone',
  shoot: 'shot', sink: 'sunk', slide: 'slid', spit: 'spat', spread: 'spread', stick: 'stuck', sting: 'stung', strike: 'struck',
  sweep: 'swept', swear: 'sworn', swing: 'swung', tear: 'torn', wind: 'wound',
  bear: 'borne', beat: 'beaten', become: 'become', bet: 'bet', bind: 'bound', cling: 'clung', creep: 'crept', flee: 'fled', fling: 'flung',
  forbid: 'forbidden', grind: 'ground', kneel: 'knelt', overcome: 'overcome', shed: 'shed', shrink: 'shrunk', spin: 'spun', split: 'split',
  spring: 'sprung', stink: 'stunk', strive: 'striven', undergo: 'undergone', upset: 'upset', weep: 'wept', withdraw: 'withdrawn', wring: 'wrung',
  babysit: 'babysat', misunderstand: 'misunderstood', thrust: 'thrust', sew: 'sewn',
};

/** Longer verbs that double their last letter, being stressed there or ending in one short word: "submitted", "babysitting". */
const DOUBLES: ReadonlySet<string> = new Set(['admit', 'babysit', 'begin', 'commit', 'compel', 'control', 'equip', 'forbid', 'forget', 'occur', 'permit', 'prefer', 'quit', 'refer', 'regret', 'submit', 'transfer', 'upset']);
/** Whether a verb doubles its last letter before -ed and -ing: one short syllable ending in a single consonant does ("stop", "scrub"). */
const doubles = (v: string): boolean => DOUBLES.has(v) || /^[^aeiou]*[aeiou][^aeiouwxy]$/.test(v);

function participleOf(verb: string): string {
  const v = verb.toLowerCase();
  const irregular = IRREGULAR[v];
  if (irregular) return irregular;
  if (/e$/.test(v)) return `${v}d`;
  if (/[^aeiou]y$/.test(v)) return `${v.slice(0, -1)}ied`;
  if (doubles(v)) return `${v}${v.slice(-1)}ed`;
  return `${v}ed`;
}

/**
 * The simple past of the irregular verbs whose past is not their participle ("ate" beside "eaten"). Any other verb's
 * past is its participle: "bought", "slept", "opened".
 */
const PAST_IRREGULAR: Readonly<Record<string, string>> = {
  be: 'was', begin: 'began', choose: 'chose', come: 'came', do: 'did', draw: 'drew', drink: 'drank', drive: 'drove', eat: 'ate',
  fall: 'fell', forget: 'forgot', get: 'got', give: 'gave', go: 'went', know: 'knew', ride: 'rode', run: 'ran', see: 'saw', speak: 'spoke',
  swim: 'swam', take: 'took', throw: 'threw', wake: 'woke', wear: 'wore', write: 'wrote', break: 'broke', sing: 'sang',
  steal: 'stole', rise: 'rose', show: 'showed', lie: 'lay',
  bite: 'bit', blow: 'blew', fly: 'flew', forgive: 'forgave', freeze: 'froze', grow: 'grew', hide: 'hid', ring: 'rang', shake: 'shook',
  sink: 'sank', swear: 'swore', tear: 'tore',
  bear: 'bore', beat: 'beat', become: 'became', forbid: 'forbade', overcome: 'overcame', shrink: 'shrank', spring: 'sprang', stink: 'stank',
  strive: 'strove', undergo: 'underwent', withdraw: 'withdrew', sew: 'sewed',
};

/** Words that make "lie" the one for resting ("lie down": lay, lain). A bare "lie" is telling an untruth: lied. */
const RECLINING = /^(?:down|in|around|back|ahead|low|still|awake|there|here)$/i;
const isReclining = (first: string, rest: string[]): boolean => first.toLowerCase() === 'lie' && RECLINING.test(rest[0] ?? '');

/** "eat" is "ate", "wake up" is "woke up", "open it" is "opened it": only the first word changes. */
export function simplePast(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  if (!first) return phrase;
  const past = first.toLowerCase() === 'lie' ? (isReclining(first, rest) ? 'lay' : 'lied') : PAST_IRREGULAR[first.toLowerCase()] ?? participleOf(first);
  return [past, ...rest].join(' ');
}

/** "eat" is "eaten", "wake up" is "woken up", "open it" is "opened it": only the first word changes. */
export function pastParticiple(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  if (!first) return phrase;
  const participle = first.toLowerCase() === 'lie' ? (isReclining(first, rest) ? 'lain' : 'lied') : participleOf(first);
  return [participle, ...rest].join(' ');
}

/** The present as "he", "she" or "it" says it: "tries", "goes", "has", "is". Only the first word changes. */
export function thirdPerson(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  if (!first) return phrase;
  const v = first.toLowerCase();
  const said = v === 'be' ? 'is' : v === 'have' ? 'has' : /(s|x|z|ch|sh|[^aeiou]o)$/.test(v) ? `${v}es` : /[^aeiou]y$/.test(v) ? `${v.slice(0, -1)}ies` : `${v}s`;
  return [said, ...rest].join(' ');
}

/** How a frame's English words the slot: as the note's meaning gives it, or put in another form to fit the sentence. */
export const ENGLISH_FORMS = ['participle', 'past', 'gerund', 'comparative', 'superlative', 'plural'] as const;
export type EnglishForm = (typeof ENGLISH_FORMS)[number];

const GERUND_IRREGULAR: Readonly<Record<string, string>> = { be: 'being', die: 'dying', lie: 'lying', tie: 'tying', see: 'seeing', age: 'aging' };

function gerundOf(verb: string): string {
  const v = verb.toLowerCase();
  const irregular = GERUND_IRREGULAR[v];
  if (irregular) return irregular;
  if (/(ee|ye|oe)$/.test(v)) return `${v}ing`;
  if (/[^aeio]e$/.test(v)) return `${v.slice(0, -1)}ing`;
  if (doubles(v)) return `${v}${v.slice(-1)}ing`;
  return `${v}ing`;
}

/** "eat" is "eating", "make" is "making", "wait for" is "waiting for": only the first word changes. */
export function presentParticiple(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  return first ? [gerundOf(first), ...rest].join(' ') : phrase;
}

const COMPARATIVE_IRREGULAR: Readonly<Record<string, [string, string]>> = { good: ['better', 'best'], bad: ['worse', 'worst'], far: ['farther', 'farthest'], little: ['less', 'least'], many: ['more', 'most'], much: ['more', 'most'], fun: ['more fun', 'most fun'], wrong: ['more wrong', 'most wrong'], right: ['more right', 'most right'], bitter: ['more bitter', 'most bitter'], sour: ['more sour', 'most sour'] };

/** A short word takes -er and -est; a long one takes "more" and "most". Two syllables take -er only when they end in -y, -ow or -er. The -le of "simple" isn't counted, so "terrible" counts two and is long. */
function gradeOf(word: string): [string, string] {
  const w = word.toLowerCase();
  const irregular = COMPARATIVE_IRREGULAR[w];
  if (irregular) return irregular;
  const syllables = (w.replace(/e$/, '').match(/[aeiouy]+/g) ?? []).length;
  const short = syllables <= 1 || (syllables === 2 && /(y|ow|er)$/.test(w));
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

const PLURAL_IRREGULAR: Readonly<Record<string, string>> = { mango: 'mangoes', tomato: 'tomatoes', potato: 'potatoes', person: 'people', child: 'children', man: 'men', woman: 'women', foot: 'feet', tooth: 'teeth', mouse: 'mice', fish: 'fish', sheep: 'sheep', moose: 'moose', shrimp: 'shrimp', rice: 'rice', water: 'water', bread: 'bread', money: 'money', goose: 'geese', ox: 'oxen', hero: 'heroes', echo: 'echoes', mosquito: 'mosquitoes', volcano: 'volcanoes', quiz: 'quizzes', deer: 'deer', souvlaki: 'souvlaki', species: 'species', series: 'series', aircraft: 'aircraft' };

/** Words that end in -man and aren't a man: "humans", "Germans". */
const NOT_A_MAN = /^(human|superhuman|german|roman|norman|ottoman|shaman|talisman|caiman)$/;

/** The endings whose plural isn't an added -s, on their own or closing a longer word ("policeman", "grandchild", "bookshelf"). Words like "roof", "chief" and "belief" only add one. */
const PLURAL_ENDINGS: readonly [RegExp, string][] = [[/man$/i, 'men'], [/child$/i, 'children'], [/(wi|li|kni)fe$/i, '$1ves'], [/(lea|loa|shel|sel|hal|cal|wol|thie|scar)f$/i, '$1ves'], [/^elf$/i, 'elves']];

function pluralWord(word: string): string {
  const w = word.toLowerCase();
  const irregular = PLURAL_IRREGULAR[w];
  if (irregular) return irregular;
  // "mothers-in-law"
  if (w.endsWith('-in-law')) return `${pluralWord(word.slice(0, -'-in-law'.length))}-in-law`;
  const ending = NOT_A_MAN.test(w) ? undefined : PLURAL_ENDINGS.find(([end]) => end.test(w));
  if (ending) return word.replace(ending[0], ending[1]);
  if (/(s|x|z|ch|sh)$/.test(w)) return `${word}es`;
  return /[^aeiou]y$/.test(w) ? `${word.slice(0, -1)}ies` : `${word}s`;
}

/** A noun's plural, for a frame that counts it ("Two coffees, please."): "glass" is "glasses", "cherry" is "cherries", "ice cream" is "ice creams". Only the last word changes, and a word with no plural ("rice") stays as it is. */
export function pluralOf(phrase: string): string {
  const words = phrase.trim().split(/\s+/);
  const last = words.pop();
  if (!last) return phrase;
  return [...words, pluralWord(last)].join(' ');
}

/** `phrase` in `form`, or as it is when no form is asked. */
export function inFormOf(phrase: string, form: EnglishForm | undefined): string {
  switch (form) {
    case 'participle': return pastParticiple(phrase);
    case 'past': return simplePast(phrase);
    case 'gerund': return presentParticiple(phrase);
    case 'comparative': return graded(phrase, false);
    case 'superlative': return graded(phrase, true);
    case 'plural': return pluralOf(phrase);
    default: return phrase;
  }
}
