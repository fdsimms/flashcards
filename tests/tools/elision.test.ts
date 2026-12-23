import { describe, expect, it } from 'vitest';
import { beforeWord } from '../../src/tools/elision';

describe('the words before the slot, spelled for the word after them', () => {
  it('drops the vowel of French le, la and de before a vowel or an h', () => {
    expect(beforeWord('fr', 'Où est le ', 'ananas')).toBe("Où est l'");
    expect(beforeWord('fr', 'Je viens de ', 'arriver')).toBe("Je viens d'");
    expect(beforeWord('fr', 'Je viens de ', 'manger')).toBe('Je viens de ');
    expect(beforeWord('es', 'Voy a la ', 'escuela')).toBe('Voy a la ');
  });

  it('says ze before s, z, sz or rz with another consonant, and before ws and wz', () => {
    for (const word of ['sprzedawcą', 'Szwecji', 'szkoły', 'znajomym', 'śniadania', 'źródła', 'żłobka', 'wsi', 'Wschodu', 'Stanów']) expect(beforeWord('pl', 'Idę z ', word), word).toBe('Idę ze ');
    for (const word of ['siostrą', 'synem', 'szefem', 'rzeki', 'zeszytem', 'żoną', 'Polski', 'Warszawy', 'Wrocławia', 'czekoladą', 'dzieckiem', 's']) expect(beforeWord('pl', 'Idę z ', word), word).toBe('Idę z ');
  });

  it('says we before w or f with another consonant', () => {
    for (const word of ['Francji', 'Wrocławiu', 'Włoszech', 'wsi']) expect(beforeWord('pl', 'Byłeś kiedyś w ', word), word).toBe('Byłeś kiedyś we ');
    for (const word of ['fabryce', 'wodzie', 'Warszawie', 'Krakowie', 'szkole']) expect(beforeWord('pl', 'Pracuję w ', word), word).toBe('Pracuję w ');
  });

  it('changes only those words, at the end of what comes before', () => {
    expect(beforeWord('pl', 'Idę do ', 'szkoły')).toBe('Idę do ');
    expect(beforeWord('pl', 'Bez ', 'szkoły')).toBe('Bez ');
    expect(beforeWord('pl', '', 'szkoła')).toBe('');
  });
});
