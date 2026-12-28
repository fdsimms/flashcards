import { describe, expect, it } from 'vitest';
import { boxValues, checkNounTyped, joinBoxes, nounAnswer, nounBoxes, nounAnswerText, nounExtrasText, nounForms, nounPrefixText, nounRating, splitForm, typedWordOf } from '../../src/core/nounAnswer';
import type { Note } from '../../src/core/types';

const note = (fields: Record<string, string>): Note => ({ id: 'n', deck: 'D', model: 'Omnilanguage', fields: { PartOfSpeech: 'noun', ...fields }, tags: [] });

describe('what a noun\'s meaning → word card asks', () => {
  it('German: the article and the plural', () => {
    const a = nounAnswer(note({ Entry: 'Tisch', Gender: 'm', Plural: 'Tische' }), 'de')!;
    expect(a.asks).toEqual([{ label: 'Article', blank: 'a ___' }, { label: 'Plural', blank: '___s' }]);
    expect(nounAnswerText(a)).toBe('der Tisch, die Tische');
    // No plural (Ruhm): the article alone.
    const ruhm = nounAnswer(note({ Entry: 'Ruhm', Gender: 'm', Plural: '-' }), 'de')!;
    expect([ruhm.asks.map((x) => x.label), nounAnswerText(ruhm)]).toEqual([['Article'], 'der Ruhm']);
  });

  it('Polish: the genitive and genitive plural, from KeyForms first and else Forms', () => {
    const dom = note({ Entry: 'dom', Gender: 'm', KeyForms: 'genitive: domu\nplural: domy', Forms: 'genitive · singular: domu<br>genitive · plural: domów' });
    const a = nounAnswer(dom, 'pl')!;
    expect([a.asks, nounAnswerText(a), a.article]).toEqual([[{ label: 'Genitive', blank: 'of ___' }, { label: 'Genitive plural', blank: 'of ___s' }], 'dom, domu, domów', undefined]);
    // A plural-only noun: its genitive is a plural, and there's no second one.
    const spodnie = nounAnswer(note({ Entry: 'spodnie', Gender: 'pl', Forms: 'genitive · plural: spodni' }), 'pl')!;
    expect([spodnie.asks.map((x) => x.label), nounAnswerText(spodnie)]).toEqual([['Genitive'], 'spodnie, spodni']);
  });

  it('Russian: the genitive', () => {
    expect(nounAnswerText(nounAnswer(note({ Entry: 'день', Gender: 'm', KeyForms: 'genitive: дня' }), 'ru')!)).toBe('день, дня');
  });

  it('French: always un or une, even before a vowel, and des for a plural-only noun', () => {
    expect(nounAnswerText(nounAnswer(note({ Entry: 'arbre', Gender: 'm' }), 'fr')!)).toBe('un arbre');
    expect(nounAnswerText(nounAnswer(note({ Entry: "l'école", Gender: 'f' }), 'fr')!)).toBe('une école');
    const v = nounAnswer(note({ Entry: 'vacances', Gender: 'f pl' }), 'fr')!;
    expect([v.asks.map((x) => x.label), nounAnswerText(v)]).toEqual([['Article'], 'des vacances']);
  });

  it('Spanish, Greek, Norwegian: the article, keeping one an Entry is written with', () => {
    expect(nounAnswerText(nounAnswer(note({ Entry: 'mesa', Gender: 'f' }), 'es')!)).toBe('la mesa');
    expect(nounAnswerText(nounAnswer(note({ Entry: 'el agua', Gender: 'f' }), 'es')!)).toBe('el agua');
    expect(nounAnswerText(nounAnswer(note({ Entry: 'σπίτι', Gender: 'n' }), 'el')!)).toBe('το σπίτι');
    expect(nounAnswer(note({ Entry: 'bok', Gender: 'f' }), 'nb')!.asks.map((x) => x.label)).toEqual(['Article']);
  });

  it('Norwegian: the article, the definite form and the plural, from Forms', () => {
    const bil = nounAnswer(note({ Entry: 'bil', Gender: 'm', Forms: 'definite · singular: bilen<br>indefinite · plural: biler<br>definite · plural: bilene' }), 'nb')!;
    expect([bil.asks, nounAnswerText(bil)]).toEqual([[{ label: 'Indefinite', blank: 'a ___' }, { label: 'Definite', blank: 'the ___' }, { label: 'Plural', blank: '___s' }], 'en bil, bilen, biler']);
    // A Plural field written by hand comes first; a feminine's definite is right in either spelling.
    const bok = nounAnswer(note({ Entry: 'bok', Gender: 'f', Plural: 'bøker', Forms: 'definite · singular: boken' }), 'nb')!;
    expect(nounAnswerText(bok)).toBe('ei bok, boken, bøker');
    expect(bok.extras[0].answers).toEqual(['boken', 'boka']);
    expect(checkNounTyped(bok, 'en bok boka bøker').parts.map((p) => p.verdict)).toEqual(['right', 'right', 'right']);
    // With no forms yet, the article alone.
    expect(nounAnswer(note({ Entry: 'hus', Gender: 'n' }), 'nb')!.asks.map((x) => x.label)).toEqual(['Article']);
  });

  it('Thai: the classifier', () => {
    const a = nounAnswer(note({ Entry: 'หมา', Classifier: 'ตัว' }), 'th')!;
    expect([a.asks, nounAnswerText(a), nounExtrasText(a)]).toEqual([[{ label: 'Counted with two', blank: '___ 2 ___' }], 'หมาสองตัว', 'สองตัว']);
    // Typed with the number, without it, or after a comma: the same answer.
    for (const typed of ['หมาสองตัว', 'หมา สอง ตัว', 'หมาตัว', 'หมา, ตัว', 'หมา, สองตัว']) expect(checkNounTyped(a, typed)).toMatchObject({ wordRight: true, parts: [{ verdict: 'right' }] });
    expect(checkNounTyped(a, 'หมา, สองคน').parts[0].verdict).toBe('wrong');
    expect(typedWordOf(a, 'หมาสองตัว')).toBe('หมา');
  });

  it('Thai: a noun that is its own classifier is counted without repeating it', () => {
    const a = nounAnswer(note({ Entry: 'คน', Classifier: 'คน' }), 'th')!;
    expect([a.asks, nounAnswerText(a), nounExtrasText(a), nounPrefixText(a), a.extras]).toEqual([[{ label: 'Counted with two', blank: '2 ___' }], 'สองคน', '', 'สอง', []]);
    for (const typed of ['คน', 'สองคน', 'สอง คน', 'คนสองคน']) expect(checkNounTyped(a, typed)).toMatchObject({ wordRight: true, parts: [] });
    expect(typedWordOf(a, 'สองคน')).toBe('คน');
    // Another classifier of the same noun is still asked apart from it.
    expect(nounAnswer(note({ Entry: 'คน', Classifier: 'คน, ท่าน' }), 'th')!.selfCounted).toBe(true);
  });

  it('nothing for a word that isn\'t a noun, a gender it can\'t name, or a language that asks nothing more', () => {
    expect(nounAnswer(note({ Entry: 'gehen', PartOfSpeech: 'verb' }), 'de')).toBeUndefined();
    expect(nounAnswer(note({ Entry: 'estudiante', Gender: 'm/f' }), 'es')).toBeUndefined();
    expect(nounAnswer(note({ Entry: '犬' }), 'ja')).toBeUndefined();
    expect(nounAnswer(note({ Entry: 'dom', Gender: 'm' }), 'pl')).toBeUndefined();
  });
});

describe('checking what was typed', () => {
  const tisch = nounAnswer(note({ Entry: 'Tisch', Gender: 'm', Plural: 'Tische' }), 'de')!;
  const verdicts = (typed: string, a = tisch) => checkNounTyped(a, typed).parts.map((p) => p.verdict);

  it('checks the word, the article and each extra on its own', () => {
    expect(checkNounTyped(tisch, 'der Tisch, die Tische')).toMatchObject({ wordRight: true });
    expect(verdicts('der Tisch, die Tische')).toEqual(['right', 'right']);
    expect(verdicts('der Tisch, die Tischen')).toEqual(['right', 'wrong']);
    expect(verdicts('die Tisch, die Tische')).toEqual(['wrong', 'right']);
    expect(verdicts('Tisch')).toEqual(['missing', 'missing']);
    expect(checkNounTyped(tisch, 'der Stuhl, die Stühle').wordRight).toBe(false);
  });

  it('outlines Again for a missed word, Hard for a missed part, nothing when all is right', () => {
    expect(nounRating(checkNounTyped(tisch, 'der Stuhl, die Tische'))).toBe(1);
    expect(nounRating(checkNounTyped(tisch, 'Tisch, die Tische'))).toBe(2);
    expect(nounRating(checkNounTyped(tisch, 'der Tisch, die Tische'))).toBeUndefined();
    expect(nounRating(checkNounTyped(tisch, 'Tisch, die Tische'), false)).toBeUndefined();
  });

  it('takes an accent slip in an extra as right, and either article a Norwegian feminine noun takes', () => {
    const dom = nounAnswer(note({ Entry: 'dom', Gender: 'm', KeyForms: 'genitive: domu', Forms: 'genitive · plural: domów' }), 'pl')!;
    expect(verdicts('dom, domu, domow', dom)).toEqual(['right', 'almost']);
    expect(nounRating(checkNounTyped(dom, 'ten dom, domu, domow'))).toBeUndefined();
    const bok = nounAnswer(note({ Entry: 'bok', Gender: 'f' }), 'nb')!;
    expect([verdicts('en bok', bok), verdicts('ei bok', bok)]).toEqual([['right'], ['right']]);
  });

  it('splits extras typed with spaces instead of commas, and takes a German plural without its die', () => {
    const dom = nounAnswer(note({ Entry: 'dom', Gender: 'm', KeyForms: 'genitive: domu', Forms: 'genitive · plural: domów' }), 'pl')!;
    expect(checkNounTyped(dom, 'dom domu domów')).toMatchObject({ wordRight: true });
    expect(verdicts('dom domu domów', dom)).toEqual(['right', 'right']);
    expect(verdicts('dom', dom)).toEqual(['missing', 'missing']);
    expect(verdicts('der Tisch die Tische')).toEqual(['right', 'right']);
    expect(verdicts('der Tisch Tische')).toEqual(['right', 'right']);
    expect(verdicts('der Tisch, Tische')).toEqual(['right', 'right']);
    expect(checkNounTyped(tisch, 'der Tisch')).toMatchObject({ wordRight: true });
    expect(verdicts('der Tisch')).toEqual(['right', 'missing']);
    expect(nounAnswerText(tisch)).toBe('der Tisch, die Tische');
  });

  it('gives each form a box under its name, and checks them by box', () => {
    const ru = nounAnswer(note({ Entry: 'январь', Gender: 'm', KeyForms: 'genitive: января' }), 'ru')!;
    expect(nounBoxes(ru)).toEqual(['Word', 'Genitive (of ___)']);
    expect(nounBoxes(tisch)).toEqual(['Word, with its article', 'Plural (___s)']);
    expect(nounBoxes(nounAnswer(note({ Entry: 'mesa', Gender: 'f' }), 'es')!)).toEqual([]);
    expect(nounBoxes(nounAnswer(note({ Entry: 'หมา', Classifier: 'ตัว' }), 'th')!)).toEqual(['Word', 'Classifier']);

    const check = (word: string, form: string) => checkNounTyped(ru, joinBoxes([word, form]));
    expect(check('январь', 'января')).toMatchObject({ wordRight: true, parts: [{ verdict: 'right' }] });
    expect(check('январь', '')).toMatchObject({ wordRight: true, parts: [{ verdict: 'missing' }] });
    expect(check('', 'января')).toMatchObject({ wordRight: false, parts: [{ verdict: 'right' }] });
    expect(joinBoxes(['', ''])).toBe('');
    expect(boxValues(joinBoxes(['', 'января']), 2)).toEqual(['', 'января']);
    // What was spoken has no boxes to it: all of it is in the first.
    expect(boxValues('январь января', 2)).toEqual(['январь января', '']);
    // An empty box keeps its place: a word of two words isn't split to fill it.
    const road = nounAnswer(note({ Entry: 'железная дорога', Gender: 'f', KeyForms: 'genitive: железной дороги' }), 'ru')!;
    expect(typedWordOf(road, joinBoxes(['железная дорога', '']))).toBe('железная дорога');
  });

  it('splits a Thai classifier typed straight after the word', () => {
    const a = nounAnswer(note({ Entry: 'หมา', Classifier: 'ตัว' }), 'th')!;
    expect(typedWordOf(a, 'หมาตัว')).toBe('หมา');
    expect(verdicts('หมาตัว', a)).toEqual(['right']);
    expect(verdicts('หมา, อัน', a)).toEqual(['wrong']);
  });

  it('forms line: what each form shares with the word is the stem, the rest is the ending', () => {
    expect(splitForm('tilbakemelding', 'tilbakemeldingen')).toEqual({ lead: '', stem: 'tilbakemelding', ending: 'en' });
    expect(splitForm('Tisch', 'die Tische')).toEqual({ lead: 'die ', stem: 'Tisch', ending: 'e' });
    expect(splitForm('dom', 'domów')).toEqual({ lead: '', stem: 'dom', ending: 'ów' });
    // An umlaut or a vowel change leaves one letter in common: shown whole.
    expect(splitForm('bok', 'bøker')).toEqual({ lead: '', stem: '', ending: 'bøker' });
    // A form that is a prefix of the word (a plural-only noun's genitive) has no ending: shown whole.
    expect(splitForm('spodnie', 'spodni')).toEqual({ lead: '', stem: '', ending: 'spodni' });
  });

  it('forms: the first spelling of each extra, and none for a Thai count', () => {
    const bok = nounAnswer(note({ Entry: 'bok', Gender: 'f', Plural: 'bøker', Forms: 'definite · singular: boken' }), 'nb')!;
    expect(nounForms(bok)).toEqual(['boken', 'bøker']);
    expect(nounForms(nounAnswer(note({ Entry: 'หมา', Classifier: 'ตัว' }), 'th')!)).toEqual([]);
  });
});
