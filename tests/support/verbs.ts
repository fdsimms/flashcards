import type { Card, Note } from '../../src/core/types';
import type { Language } from '../../src/reader/api';
import { tenseVerbOf, type TenseVerb } from '../../src/tools/tenseCards';
import { tenseLabels } from '../../src/tools/verbGroups';

/** Verbs for the lesson tests, made up here: everyday ones, never a learner's own notes. */

/** The Forms lines of one tense, from its forms in the order the fill writes them: "canto cantas canta cantamos cantáis cantan". `*` marks an irregular one. */
export function forms(language: Language, tense: string, words: string): string {
  const list = words.split(words.includes(', ') ? ', ' : ' ');
  return tenseLabels(language, tense).map((label, i) => {
    const word = list[i].replace('*', '');
    return `${tense} · ${label}: ${list[i].endsWith('*') ? `<span class="irregular">${word}</span>` : word}`;
  }).join('<br>');
}

/** A verb's note: `tenses` are its forms by tense. Its id is the verb itself. */
export function verbNote(language: Language, entry: string, tenses: Record<string, string>, deck = 'Deck'): Note {
  const lines = Object.entries(tenses).map(([tense, words]) => forms(language, tense, words)).join('<br>');
  return { id: entry, type: 'Omnilanguage', deck, tags: ['cat::action'], fields: { Entry: entry, Meaning: `to ${entry}`, Forms: lines } } as unknown as Note;
}
export const verbOf = (note: Note): TenseVerb => tenseVerbOf(note)!;

/** A note's word card, well known unless told otherwise. */
export const wordCard = (noteId: string, state = 2, days = 30, due = new Date(2026, 10, 10, 12)): Card =>
  ({ id: `c-${noteId}`, noteId, kind: 'forward', sched: { state, scheduledDays: days, due: due.toISOString() } } as unknown as Card);

/** Spanish verbs of each plain group, two with a change and one of its own, in the present. */
export const SPANISH = {
  cantar: verbNote('es', 'cantar', { present: 'canto cantas canta cantamos cantáis cantan' }),
  lavar: verbNote('es', 'lavar', { present: 'lavo lavas lava lavamos laváis lavan' }),
  barrer: verbNote('es', 'barrer', { present: 'barro barres barre barremos barréis barren' }),
  correr: verbNote('es', 'correr', { present: 'corro corres corre corremos corréis corren' }),
  subir: verbNote('es', 'subir', { present: 'subo subes sube subimos subís suben' }),
  cerrar: verbNote('es', 'cerrar', { present: 'cierro* cierras* cierra* cerramos cerráis cierran*' }),
  tener: verbNote('es', 'tener', { present: 'tengo* tienes* tiene* tenemos tenéis tienen*' }),
  ser: verbNote('es', 'ser', { present: 'soy* eres* es* somos* sois* son*' }),
};
