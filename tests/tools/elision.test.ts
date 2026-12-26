import { describe, expect, it } from 'vitest';
import { beforeWord } from '../../src/tools/elision';

describe('the words before the slot, spelled for the word after them', () => {
  it('drops the vowel of French le, la and de before a vowel or an h', () => {
    expect(beforeWord('fr', 'Où est le ', 'ananas')).toBe("Où est l'");
    expect(beforeWord('fr', 'Je viens de ', 'arriver')).toBe("Je viens d'");
    expect(beforeWord('fr', 'Je viens de ', 'manger')).toBe('Je viens de ');
    expect(beforeWord('es', 'Voy a la ', 'escuela')).toBe('Voy a la ');
  });

  it('spells the other short French words for a vowel too', () => {
    const before: [string, string, string][] = [['Je vais au ', 'hôtel', "Je vais à l'"], ['À côté du ', 'aéroport', "À côté de l'"], ["C'est ma ", 'amie', "C'est mon "], ['Je prends ce ', 'imperméable', 'Je prends cet '], ['Je ', 'habite', "J'"],
      ['Du ', 'ail', "De l'"], ['Ce ', 'hôtel', 'Cet ']];
    for (const [text, word, said] of before) expect(beforeWord('fr', text, word), text).toBe(said);
    for (const word of ['haricot', 'homard', 'banane']) expect(beforeWord('fr', 'Je voudrais le ', word), word).toBe('Je voudrais le ');
  });

  it('says el and un before a feminine Spanish noun that starts with a stressed a', () => {
    const before: [string, string, string][] = [['¿Me da la ', 'agua', '¿Me da el '], ['Una ', 'agua', 'Un '], ['Tengo una ', 'arma', 'Tengo un '], ['Voy a la ', 'aula', 'Voy al '], ['Al lado de la ', 'aula', 'Al lado del ']];
    for (const [text, word, said] of before) expect(beforeWord('es', text, word), text).toBe(said);
    for (const word of ['amiga', 'arena', 'mesa']) expect(beforeWord('es', 'Es la ', word), word).toBe('Es la ');
  });

  it('says ze before s, z, sz or rz with another consonant, and before ws and wz', () => {
    for (const word of ['sprzedawcą', 'Szwecji', 'szkoły', 'znajomym', 'śniadania', 'źródła', 'żłobka', 'wsi', 'Wschodu', 'Stanów']) expect(beforeWord('pl', 'Idę z ', word), word).toBe('Idę ze ');
    for (const word of ['siostrą', 'synem', 'szefem', 'rzeki', 'zeszytem', 'żoną', 'Polski', 'Warszawy', 'Wrocławia', 'czekoladą', 'dzieckiem', 's']) expect(beforeWord('pl', 'Idę z ', word), word).toBe('Idę z ');
  });

  it('says we before w or f with another consonant', () => {
    for (const word of ['Francji', 'Wrocławiu', 'Włoszech', 'wsi']) expect(beforeWord('pl', 'Byłeś kiedyś w ', word), word).toBe('Byłeś kiedyś we ');
    for (const word of ['fabryce', 'wodzie', 'Warszawie', 'Krakowie', 'szkole']) expect(beforeWord('pl', 'Pracuję w ', word), word).toBe('Pracuję w ');
  });

  it('says на for в before a Russian noun that takes it', () => {
    for (const word of ['почту', 'вокзал', 'рынок', 'кухне', 'площади', 'заводе', 'море', 'улицу', 'концерт', 'работу']) expect(beforeWord('ru', 'Я иду в ', word), word).toBe('Я иду на ');
    for (const word of ['школу', 'магазин', 'город', 'полку', 'горле', 'Москве', 'кафе', 'понедельник']) expect(beforeWord('ru', 'Я иду в ', word), word).toBe('Я иду в ');
    expect(beforeWord('ru', 'В ', 'почте')).toBe('На ');
  });

  it('says во, со and об where Russian does', () => {
    for (const word of ['вторник', 'Франции', 'дворе']) expect(beforeWord('ru', 'Это в ', word), word).toBe('Это во ');
    for (const word of ['воде', 'фильме', 'дворце', 'среду']) expect(beforeWord('ru', 'Это в ', word), word).toBe('Это в ');
    for (const word of ['студентом', 'вторника', 'среды', 'щенком', 'школьником']) expect(beforeWord('ru', 'Я иду с ', word), word).toBe('Я иду со ');
    for (const word of ['сестрой', 'братом', 'женой', 'четверга', 'врачом']) expect(beforeWord('ru', 'Я иду с ', word), word).toBe('Я иду с ');
    for (const word of ['Англии', 'официанте', 'этом', 'учителе']) expect(beforeWord('ru', 'Я думаю о ', word), word).toBe('Я думаю об ');
    for (const word of ['ёлке', 'яблоке', 'книге', 'еде']) expect(beforeWord('ru', 'Я думаю о ', word), word).toBe('Я думаю о ');
    expect(beforeWord('ru', 'Я скучаю по ', 'семье')).toBe('Я скучаю по ');
  });

  it('says på for i before a Norwegian place that takes it', () => {
    for (const word of ['kjøkkenet', 'badet', 'skolen', 'sykehuset', 'flyplassen', 'hytta', 'øya', 'Lillehammer']) expect(beforeWord('nb', 'Den er i ', word), word).toBe('Den er på ');
    for (const word of ['stua', 'butikken', 'byen', 'Norge', 'koppen', 'banken']) expect(beforeWord('nb', 'Den er i ', word), word).toBe('Den er i ');
    expect(beforeWord('nb', 'Jeg jobber i et ', 'kontor')).toBe('Jeg jobber på et ');
    expect(beforeWord('nb', 'Jeg har vondt i ', 'øyet')).toBe('Jeg har vondt i ');
  });

  it('changes only those words, at the end of what comes before', () => {
    expect(beforeWord('pl', 'Idę do ', 'szkoły')).toBe('Idę do ');
    expect(beforeWord('pl', 'Bez ', 'szkoły')).toBe('Bez ');
    expect(beforeWord('pl', '', 'szkoła')).toBe('');
  });
});
