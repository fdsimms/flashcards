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

/** "eat" is "eaten", "wake up" is "woken up", "open it" is "opened it": only the first word changes. */
export function pastParticiple(phrase: string): string {
  const [first, ...rest] = phrase.trim().split(/\s+/);
  return first ? [participleOf(first), ...rest].join(' ') : phrase;
}
