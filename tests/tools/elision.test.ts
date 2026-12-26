import { describe, expect, it } from 'vitest';
import { beforeWord, withSecondAccent, wordAsSaid } from '../../src/tools/elision';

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

  it('says na for w before a Polish place that takes it', () => {
    for (const word of ['poczcie', 'dworcu', 'lotnisku', 'plaży', 'stacji', 'rynku']) expect(beforeWord('pl', 'Pracuję w ', word), word).toBe('Pracuję na ');
    for (const word of ['szkole', 'Krakowie', 'banku', 'placówce', 'restauracji']) expect(beforeWord('pl', 'Pracuję w ', word), word).toBe('Pracuję w ');
    expect(beforeWord('pl', 'Idę do ', 'poczty')).toBe('Idę do ');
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

  it('drops the ν of Greek την, στην and μην before a consonant that lets it go', () => {
    for (const word of ['Δευτέρα', 'γυναίκα', 'μητέρα', 'σοκολάτα', 'φίλη', 'νύχτα', 'χώρα']) expect(beforeWord('el', 'Θέλω την ', word), word).toBe('Θέλω τη ');
    for (const word of ['Αμερική', 'εβδομάδα', 'καρέκλα', 'πόλη', 'τσάντα', 'μπίρα', 'ντομάτα', 'γκαρσονιέρα', 'ξαδέρφη', 'ψαριά']) expect(beforeWord('el', 'Θέλω την ', word), word).toBe('Θέλω την ');
    expect(beforeWord('el', 'Πάω στην ', 'δουλειά')).toBe('Πάω στη ');
    expect(beforeWord('el', 'Μην ', 'φύγεις')).toBe('Μη ');
    // Not τον, έναν or δεν, which keep it, and not a word that only ends the same way.
    for (const before of ['Θέλω τον ', 'Θέλω έναν ', 'Δεν ', 'Αυτήν ']) expect(beforeWord('el', before, 'φίλο'), before).toBe(before);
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

describe('the word in the slot, spelled for the words around it', () => {
  it("leaves out a Greek verb form's own particle where the sentence says one", () => {
    expect(wordAsSaid('el', 'Θέλω ', 'να γράψω', '')).toBe('να γράψω');
    expect(wordAsSaid('el', 'Θέλω να το ', 'να γράψω', '')).toBe('γράψω');
    expect(wordAsSaid('el', 'Μην ', 'να φύγεις', '')).toBe('φύγεις');
    expect(wordAsSaid('el', 'Αν ', 'να βρέξει', ', θα μείνω')).toBe('βρέξει');
    expect(wordAsSaid('el', 'Δεν θα το ', 'θα γράψω', '')).toBe('γράψω');
    expect(wordAsSaid('el', 'Δεν ', 'θα γράψω', '')).toBe('θα γράψω');
    // A word that only starts with those letters is whole.
    expect(wordAsSaid('el', 'Θα ', 'θαυμάζω', '')).toBe('θαυμάζω');
    expect(wordAsSaid('pl', 'Chcę ', 'na', ' mu')).toBe('na');
  });

  it('gives a Greek word stressed on its third syllable from the end a second accent before a possessive', () => {
    expect(wordAsSaid('el', 'Αυτό είναι το ', 'τηλέφωνο', ' μου')).toBe('τηλέφωνό');
    expect(wordAsSaid('el', 'Αυτό είναι το ', 'τηλέφωνο', ' μας')).toBe('τηλέφωνό');
    expect(wordAsSaid('el', 'Το ', 'τηλέφωνο', ' είναι καινούργιο')).toBe('τηλέφωνο');
    expect(['αυτοκίνητο', 'οικογένεια', 'δωμάτιο', 'πορτοφόλι', 'φίλος', 'παιδί', 'αρρώστια', 'μπλούζα', 'κινούμενο σχέδιο'].map(withSecondAccent))
      .toEqual(['αυτοκίνητό', 'οικογένειά', 'δωμάτιό', 'πορτοφόλι', 'φίλος', 'παιδί', 'αρρώστια', 'μπλούζα', 'κινούμενο σχέδιό']);
  });
});
