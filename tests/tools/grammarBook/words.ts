import type { Note } from '../../../src/core/types';
import { omniNote } from '../../support/fixtures';

/** Words of the owner's Polish deck, their Forms as the MCP's fill writes them. */
export const pl = (Entry: string, Meaning: string, Forms: string, over: Record<string, string> = {}): Note =>
  ({ ...omniNote({ Entry, Meaning, Language: 'polish', Forms, ...over }), id: Entry, deck: 'Languages::Polski', tags: [] });

const CASES = ['nominative', 'genitive', 'dative', 'accusative', 'instrumental', 'locative', 'vocative'];
/** A noun's Forms from its two rows, in the cases' order. */
export const declined = (singular: string, plural: string): string => {
  const [one, many] = [singular, plural].map((row) => (row ? row.split(' ') : []));
  return CASES.flatMap((c, i) => [one[i] ? `${c} · singular: ${one[i]}` : '', many[i] ? `${c} · plural: ${many[i]}` : '']).filter(Boolean).join('<br>');
};

export const OKNO = pl('okno', 'window', declined('okno okna oknu okno oknem oknie okno', 'okna okien oknom okna oknami oknach okna'));
export const KOBIETA = pl('kobieta', 'woman', declined('kobieta kobiety kobiecie kobietę kobietą kobiecie kobieto', 'kobiety kobiet kobietom kobiety kobietami kobietach kobiety'));
export const CHLEB = pl('chleb', 'bread', declined('chleb chleba chlebowi chleb chlebem chlebie chlebie', 'chleby chlebów chlebom chleby chlebami chlebach chleby'));
export const MAMA = pl('mama', 'mom', declined('mama mamy mamie mamę mamą mamie mamo', 'mamy mam mamom mamy mamami mamach mamy'));
export const CORKA = pl('córka', 'daughter', declined('córka córki córce córkę córką córce córko', 'córki córek córkom córki córkami córkach córki'));
export const PIES = pl('pies', 'dog', declined('pies psa psu psa psem psie psie', 'psy psów psom psy psami psach psy'));
export const NOC = pl('noc', 'night', declined('noc nocy nocy noc nocą nocy nocy', 'noce nocy nocom noce nocami nocach noce'));
export const BUTY = pl('buty', 'shoes', declined('', 'buty butów butom buty butami butach buty'));
export const DUZY = pl('duży', 'big', [
  'nominative · masculine: duży', 'nominative · feminine: duża', 'nominative · neuter: duże', 'nominative · virile plural: duzi', 'nominative · plural: duże',
  'genitive · masculine: dużego', 'genitive · feminine: dużej', 'genitive · plural: dużych', 'dative · masculine: dużemu', 'dative · feminine: dużej', 'dative · plural: dużym',
  'accusative · masculine animate: dużego', 'accusative · masculine: duży', 'accusative · feminine: dużą', 'accusative · neuter: duże', 'accusative · virile plural: dużych', 'accusative · plural: duże',
  'instrumental · masculine: dużym', 'instrumental · feminine: dużą', 'instrumental · plural: dużymi', 'locative · masculine: dużym', 'locative · feminine: dużej', 'locative · plural: dużych',
].join('<br>'));
export const POMAGAC = pl('pomagać', 'to help', ['present · ja: pomagam', 'present · ty: pomagasz', 'present · on: pomaga', 'present · my: pomagamy', 'present · wy: pomagacie', 'present · oni: pomagają', 'past · ja (m): pomagałem', 'past · on: pomagał'].join('<br>'));

export const NOTES: Note[] = [OKNO, KOBIETA, CHLEB, MAMA, CORKA, PIES, NOC, BUTY, DUZY, POMAGAC];
