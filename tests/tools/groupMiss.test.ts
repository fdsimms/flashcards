import { describe, expect, it } from 'vitest';
import { groupMiss } from '../../src/tools/groupMiss';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

const miss = (entry: keyof typeof SPANISH, label: string, answer: string, typed: string) => groupMiss('es', verbOf(SPANISH[entry]), `present · ${label}`, answer, typed);

describe("another group's ending", () => {
  it('is named, with the two endings side by side', () => {
    expect(miss('barrer', 'nosotros', 'barremos', 'barrimos')).toBe('You used the -ir ending. barrer is an -er verb: -emos, not -imos.');
    expect(miss('subir', 'nosotros', 'subimos', 'nosotros subemos')).toBe('You used the -er ending. subir is an -ir verb: -imos, not -emos.');
  });

  it('gives the whole forms where the stem changed', () => {
    expect(miss('cerrar', 'yo', 'cierro', 'cerro')).toBe('cerrar is an e to ie verb: cierro, not cerro.');
    const gotować = verbOf(verbNote('pl', 'gotować', { present: 'gotuję gotujesz gotuje gotujemy gotujecie gotują' }));
    const line = groupMiss('pl', gotować, 'present · my', 'gotujemy', 'gotowamy');
    expect(line).toContain('gotować is an -ować or -ywać verb');
  });

  it('says nothing of any other mistake', () => {
    expect(miss('barrer', 'nosotros', 'barremos', 'barren')).toBeUndefined();
    expect(miss('barrer', 'nosotros', 'barremos', 'xyz')).toBeUndefined();
    expect(miss('tener', 'yo', 'tengo', 'teno')).toBeUndefined();
  });
});
