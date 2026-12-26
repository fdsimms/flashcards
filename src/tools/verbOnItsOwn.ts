import type { Language } from '../reader/api';
import { spokenPerson } from './formAsk';
import { isAdjectives } from './lessonKeys';
import type { TenseVerb } from './tenseCards';
import { groupOf, labelsMadeBy, tenseGroups, tenseLabels, type VerbGroup } from './verbGroups';
import { tableShape, tableVerb, type TableShape, type TableVerb } from './verbTables';
import type { Teaching } from './verbTeaching';

/**
 * A verb learned on its own: one no group's rule covers (tener, iść), or whose group none of the deck's verbs could show a
 * whole table of. Its table comes up before the first questions about it, with the forms the usual endings don't give marked.
 */
export interface OwnVerb {
  tense: string;
  verb: TableVerb;
  /** Only the rows it has forms for. */
  shape: TableShape;
  /** What to say of it, in plain sentences. */
  lines: readonly string[];
  /** The labels to mark: what the group it's nearest to doesn't make. Empty where there's nothing to compare it with. */
  unusual: ReadonlySet<string>;
  /** The ending those would have had: "-er". */
  ending?: string;
}

const list = (words: readonly string[]): string => (words.length < 3 ? words.join(' and ') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`);

/** The table to show before a question about `verb` in `tense`, or undefined with it seen already, or a verb of a group. */
export function ownVerb(t: Teaching, verb: TenseVerb, tense: string): OwnVerb | undefined {
  const { language } = t;
  const full = tableShape(language, tense);
  const table = tableVerb(verb, language, tense);
  if (!full || !table || t.place(verb, tense) !== 'new') return undefined;
  const shape = { ...full, rows: full.rows.filter((r) => r.labels.some((l) => table.cells[l])) };
  const own = groupOf(language, tense, verb);
  if (own) return { tense, verb: table, shape, lines: [own.rule], unusual: new Set() };
  const alone = (isAdjectives(tense) && adjectiveAlone(language, table)) || `${table.entry} isn't in any group, so it's learned on its own.`;
  const near = nearest(language, tense, verb, tenseGroups(language, tense).filter((g) => !g.change && t.isDone(tense, g)));
  const labels = tenseLabels(language, tense).filter((l) => table.cells[l]);
  // One that never changes has nothing to mark.
  if (!near || labels.length < 2 || (isAdjectives(tense) && labels.every((l) => table.cells[l][0] === table.entry))) return { tense, verb: table, shape, lines: [alone], unusual: new Set() };
  const usual = new Set(near.labels);
  const unusual = labels.filter((l) => !usual.has(l));
  // An adjective's few forms are marked in its table, and read oddly in a sentence.
  if (isAdjectives(tense)) return { tense, verb: table, shape, lines: [alone], unusual: usual.size ? new Set(unusual) : new Set() };
  const name = near.group.ending ? `usual ${near.group.ending} forms` : 'usual forms';
  const who = (some: readonly string[]) => list([...new Set(some.map(spokenPerson))]);
  const said = !usual.size ? `None of its forms are the ${name}.`
    : unusual.length < usual.size ? `Only ${who(unusual)} ${unusual.length === 1 ? "doesn't" : "don't"} take the ${name}.`
    : `Only ${who(labels.filter((l) => usual.has(l)))} ${labels.filter((l) => usual.has(l)).length === 1 ? 'takes' : 'take'} the ${name}.`;
  return { tense, verb: table, shape, lines: [alone, said], unusual: usual.size ? new Set(unusual) : new Set(), ...(near.group.ending ? { ending: near.group.ending } : {}) };
}

/** What there is to say of an adjective of no kind: Norwegian bra, and Japanese いい and かっこいい. */
function adjectiveAlone(language: Language, { entry, cells }: TableVerb): string | undefined {
  const forms = Object.values(cells).map(([form]) => form);
  if (language === 'nb' && forms.every((form) => form === entry)) return `${entry} never changes.`;
  const yo = language === 'ja' && entry.endsWith('いい') ? entry.replace(/いい$/, 'よ') : undefined;
  return yo && forms.some((form) => form.startsWith(yo)) ? `${entry} changes to ${yo} before its endings.` : undefined;
}

/** Of the groups practiced, the one whose rule gives most of the verb's forms. */
function nearest(language: Language, tense: string, verb: TenseVerb, groups: readonly VerbGroup[]): { group: VerbGroup; labels: string[] } | undefined {
  const found = groups.flatMap((group) => { const labels = labelsMadeBy(language, tense, group, verb); return labels ? [{ group, labels }] : []; });
  return found.reduce<(typeof found)[number] | undefined>((best, f) => (best && best.labels.length >= f.labels.length ? best : f), undefined);
}
