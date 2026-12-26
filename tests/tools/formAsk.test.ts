import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { lessonKind } from '../../src/tools/lessonKeys';
import { groupedTenses } from '../../src/tools/verbGroups';
import { alsoSaid, beforeBlank, formBase, formLead, formNote, taughtName, verbsTitle } from '../../src/tools/formAsk';
import { FORM_LABELS } from '../../src/tools/frames';
import { englishPerson } from '../../src/tools/personLabels';
import { checkTense, TENSE_LADDERS, tenseGiven, verbQuestions, type TenseVerb } from '../../src/tools/tenseCards';
import { tenseCue } from '../../src/tools/tenseCue';

const verb = (entry: string, forms: Record<string, string>, more: Partial<TenseVerb> = {}): TenseVerb => ({
  noteId: 'n', entry, meaning: 'to do', forms: Object.entries(forms).map(([key, text]) => ({ key, group: key.split(' · ')[0], label: key.split(' · ')[1], answers: [text] })), ...more,
});
const ask = (language: Language, v: TenseVerb, tense: string) => verbQuestions(language, v, tense)[0];
const verdicts = (language: Language, v: TenseVerb, tense: string, typed: string[]) => typed.map((t) => checkTense(t, ask(language, v, tense)));

describe('what a form question says', () => {
  it('calls a form what its lesson does', () => {
    expect(taughtName('el', 'future')).toBe('future with θα');
    expect(taughtName('el', 'past')).toBe('simple past');
    expect(taughtName('fr', 'perfect')).toBe('past (passé composé)');
    expect(taughtName('ja', 'polite', 'past negative')).toBe('polite past negative');
    expect(taughtName('pl', 'genitive')).toBe('genitive');
    expect(taughtName(undefined, 'present')).toBe('present');
  });

  it('prints what comes before the blank', () => {
    expect(beforeBlank('el', 'future', 'εγώ')).toBe('εγώ θα');
    expect(beforeBlank('es', 'present subjunctive', 'él')).toBe('que él');
    expect(beforeBlank('fr', 'subjunctive', 'ils')).toBe("qu'ils");
    expect(beforeBlank('fr', 'subjunctive', 'je')).toBe('que je');
    expect(beforeBlank('pl', 'past', 'ja (f)')).toBe('ja');
    expect(formLead('de', 'past')).toBeUndefined();
  });

  it('says what to type where it is more than the verb', () => {
    const note = (language: Language, tense: string, person: string, entry: string, answer: string) => formNote(language, { tense, person, entry, answers: [answer] });
    expect(note('el', 'perfect', 'εγώ', 'γράφω', 'έχω γράψει')).toBe('Type a form of έχω and the verb.');
    expect(note('el', 'future', 'εγώ', 'γράφω', 'θα γράψω')).toBeUndefined();
    expect(note('fr', 'present', 'je', 'se lever', 'me lève')).toBe('Type the verb and its pronoun.');
    expect(note('fr', 'perfect', 'il', 'se lever', "il s'est levé")).toBe('Type a form of avoir or être, the verb and its pronoun.');
    expect(note('pl', 'present', 'ja', 'bać się', 'boję się')).toBe('Type the verb and się.');
    // A separable verb's two words are the verb.
    expect(note('de', 'present', 'ich', 'aufstehen', 'stehe auf')).toBeUndefined();
    expect(note('ru', 'future', 'я', 'добиться', 'добьюсь')).toBeUndefined();
    expect(note('ru', 'future', 'я', 'читать', 'буду читать')).toBe('Type a form of буду and the verb.');
  });

  it('makes a form from one that is a line of the Forms field', () => {
    for (const [language, tense] of [['el', 'future'], ['el', 'subjunctive'], ['el', 'perfect'], ['el', 'pluperfect'], ['es', 'present subjunctive'], ['fr', 'imperfect'], ['fr', 'subjunctive']] as const) {
      expect(FORM_LABELS[language], `${language} ${tense}`).toContain(formBase(language, tense)!.key);
    }
  });

  it('puts every tense a card asks in a cue: who says it, or a Japanese form by its whole name', () => {
    for (const [language, tenses] of Object.entries(TENSE_LADDERS) as [Language, readonly string[]][]) {
      for (const key of FORM_LABELS[language] ?? []) {
        const [tense, person] = key.split(' · ');
        // A perfect's participle and a progressive's gerund are asked with their helping verb's person; a Japanese stem isn't asked.
        if (!tenses.includes(tense) || person === 'stem' || (language !== 'ja' && !englishPerson(language, person))) continue;
        expect(tenseCue(language, { tense, person, meaning: 'to do', entry: 'x', answers: ['x'] })?.english ?? (tense === 'te-form' ? 'none' : undefined), `${language} ${key}`).toBeTruthy();
      }
    }
  });
});

describe('typing what the card prints, or leaving it out', () => {
  it("takes a perfect with its person or without", () => {
    expect(verdicts('fr', verb('tenir', { 'perfect · participle': 'tenu' }), 'perfect', ['a tenu', 'il a tenu', 'tenu', 'est tenu'])).toEqual(['right', 'right', 'wrong', 'wrong']);
    expect(verdicts('de', verb('machen', { 'perfect · participle': 'gemacht' }), 'perfect', ['habe gemacht', 'ich habe gemacht'])).toEqual(['right', 'right']);
    expect(verdicts('nb', verb('skrive', { 'perfect · participle': 'skrevet' }), 'perfect', ['har skrevet', 'jeg har skrevet'])).toEqual(['right', 'right']);
    expect(verdicts('es', verb('tener', { 'perfect · participle': 'tenido' }), 'perfect', ['he tenido', 'yo he tenido'])).toEqual(['right', 'right']);
  });

  it('takes a verb with θα, να or que, or without', () => {
    const el = verb('γράφω', { 'future · εγώ': 'θα γράψω', 'subjunctive · εγώ': 'να γράψω', 'present · εγώ': 'γράφω' });
    expect(verdicts('el', el, 'future', ['γράψω', 'θα γράψω', 'εγώ θα γράψω', 'γράφω'])).toEqual(['right', 'right', 'right', 'wrong']);
    expect(verdicts('el', el, 'subjunctive', ['γράψω', 'να γράψω'])).toEqual(['right', 'right']);
    expect(tenseGiven('γράφω', ask('el', el, 'future'))).toBe('present · εγώ');
    expect(verdicts('fr', verb('parler', { 'subjunctive · il': 'parle' }), 'subjunctive', ['parle', "qu'il parle", 'il parle', 'que parle'])).toEqual(['right', 'right', 'right', 'right']);
  });

  it("takes German's würde with the infinitive, as its lesson teaches", () => {
    const gehen = verb('gehen', { 'subjunctive II · ich': 'ginge' });
    expect(verdicts('de', gehen, 'subjunctive II', ['ginge', 'würde gehen', 'ich würde gehen', 'würdest gehen'])).toEqual(['right', 'right', 'right', 'wrong']);
    expect(alsoSaid('de', 'subjunctive II', 'ich', 'sich freuen')).toEqual([]);
    expect(alsoSaid('de', 'past', 'ich', 'gehen')).toEqual([]);
  });

  it('puts back an elided je', () => {
    expect(verdicts('fr', verb('espérer', { 'present · je': "j'espère" }), 'present', ['espère', "j'espère"])).toEqual(['right', 'right']);
  });
});

describe('verbsTitle', () => {
  it('names the tense as a learner would say it, in every language', () => {
    expect([verbsTitle('es', 'present'), verbsTitle('es', 'imperative'), verbsTitle('el', 'subjunctive')]).toEqual(['Verbs in the present', 'Verbs in commands', 'Verbs after να']);
    expect([verbsTitle('ja', 'past'), verbsTitle('ja', 'negative')].every((t) => /^Verbs in the (past|.+ form)$/.test(t))).toBe(true);
    expect([verbsTitle('pl', 'genitive · singular'), verbsTitle('pl', 'genitive · plural')]).toEqual(['Nouns in the genitive', 'Nouns in the genitive plural']);
    for (const language of LANGUAGE_ORDER) for (const tense of groupedTenses(language)) if (lessonKind(tense) === 'verb') expect(verbsTitle(language, tense)).toMatch(/^Verbs (in|after) /);
  });
});
