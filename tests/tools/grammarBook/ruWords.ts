import type { Note } from '../../../src/core/types';
import { omniNote } from '../../support/fixtures';

/** A few words as the owner's Russian deck has them: Stress beside the word, and Forms as the MCP's fill writes them (no stress in them). */
export const ru = (Entry: string, Stress: string, Meaning: string, Forms: string, over: Record<string, string> = {}, tags: string[] = []): Note =>
  ({ ...omniNote({ Entry, Meaning, Stress, Language: 'russian', Forms, ...over }), id: Entry, deck: 'Languages::Русский', tags });

const CASES = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'prepositional'];
const declined = (singular: string, plural: string): string => {
  const [one, many] = [singular, plural].map((row) => (row ? row.split(' ') : []));
  return CASES.flatMap((c, i) => [one[i] ? `${c} · singular: ${one[i]}` : '', many[i] ? `${c} · plural: ${many[i]}` : '']).filter(Boolean).join('<br>');
};

export const VESNA = ru('весна', 'весна́', 'spring', declined('весна весны весне весну весной весне', 'вёсны вёсен вёснам вёсны вёснами вёснах'));
export const KOLTSO = ru('кольцо', 'кольцо́', 'ring', declined('кольцо кольца кольцу кольцо кольцом кольце', 'кольца колец кольцам кольца кольцами кольцах'));
export const DRUG = ru('друг', '', 'friend', declined('друг друга другу друга другом друге', 'друзья друзей друзьям друзей друзьями друзьях'));
export const STOL = ru('стол', '', 'table', declined('стол стола столу стол столом столе', 'столы столов столам столы столами столах'));
export const NOCH = ru('ночь', '', 'night', declined('ночь ночи ночи ночь ночью ночи', 'ночи ночей ночам ночи ночами ночах'));
export const REBENOK = ru('ребёнок', '', 'child', declined('ребёнок ребёнка ребёнку ребёнка ребёнком ребёнке', 'дети детей детям детей детьми детях'));
export const VREMYA = ru('время', 'вре́мя', 'time', declined('время времени времени время временем времени', 'времена времён временам времена временами временах'));
export const NOVYJ = ru('новый', 'но́вый', 'new', [
  'nominative · masculine: новый', 'nominative · feminine: новая', 'nominative · neuter: новое', 'nominative · plural: новые',
  'genitive · masculine: нового', 'genitive · feminine: новой', 'genitive · neuter: нового', 'genitive · plural: новых',
  'dative · masculine: новому', 'dative · feminine: новой', 'dative · neuter: новому', 'dative · plural: новым',
  'accusative · masculine: новый', 'accusative · masculine animate: нового', 'accusative · feminine: новую', 'accusative · neuter: новое', 'accusative · plural: новые', 'accusative · plural animate: новых',
  'instrumental · masculine: новым', 'instrumental · feminine: новой', 'instrumental · neuter: новым', 'instrumental · plural: новыми',
  'prepositional · masculine: новом', 'prepositional · feminine: новой', 'prepositional · neuter: новом', 'prepositional · plural: новых',
].join('<br>'));

const verb = (word: string, stress: string, meaning: string, partner: string, aspect: string, forms: Record<string, string>) =>
  ru(word, stress, meaning, Object.entries(forms).map(([key, form]) => `${key}: ${form}`).join('<br>'), { AspectPartner: partner }, [aspect]);
export const CHITAT = verb('читать', 'чита́ть', 'to read', 'прочитать', 'imperfective', { 'present · я': 'читаю', 'past · он': 'читал', 'future · я': 'буду читать', 'imperative · ты': 'читай' });
export const PROCHITAT = verb('прочитать', 'прочита́ть', 'to read', 'читать', 'perfective', { 'past · он': 'прочитал', 'future · я': 'прочитаю', 'imperative · ты': 'прочитай' });
export const MOCH = verb('мочь', '', 'to be able to', 'смочь', 'imperfective', { 'present · я': 'могу', 'past · он': 'мог', 'future · я': 'буду мочь' });
export const SMOCH = verb('смочь', '', 'to be able to', 'мочь', 'perfective', { 'past · он': 'смог', 'future · я': 'смогу' });

export const RU_NOTES: Note[] = [VESNA, KOLTSO, DRUG, STOL, NOCH, REBENOK, VREMYA, NOVYJ, CHITAT, PROCHITAT, MOCH, SMOCH];
