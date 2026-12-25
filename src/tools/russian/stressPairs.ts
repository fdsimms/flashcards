import type { HearingWord } from '../hearing';
import { RUSSIAN_HEARING } from './hearing';

/** Words spelled the same and told apart by their stress alone, for the grammar book's page on it: some of Hearing sounds' own pairs, by their spelling. */
const SHOWN = ['замок', 'дома', 'плачу', 'дорога'];

export const STRESS_PAIRS: readonly (readonly HearingWord[])[] = SHOWN.flatMap((spelling) => RUSSIAN_HEARING.sets.filter((s) => s.sound === 'stress' && s.words[0].say === spelling).map((s) => s.words));
