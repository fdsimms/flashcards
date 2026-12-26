import { describe, expect, it } from 'vitest';
import type { PracticeRecord, WordForm } from '../../src/core/forms';
import { FORM_LABELS } from '../../src/tools/frames';
import {
  TENSE_LADDERS, TENSE_QUESTIONS, askedForms, checkTense, formGroups, tenseGiven, tenseQuestions, tenseRating, tenseRecord, tenseStepId, verbQuestions,
  type TenseVerb,
  tenseVerbs,
} from '../../src/tools/tenseCards';
import { isReflexive } from '../../src/tools/formAsk';
import type { Language } from '../../src/reader/api';
import { SPANISH, verbNote, verbOf } from '../support/verbs';

/** A seeded random, so shuffles are the same every run. */
function seeded(seed = 1) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const form = (key: string, answers: string[], irregular = false): WordForm => {
  const [group, label] = key.split(' · ');
  return { key, group, label, answers, ...(irregular ? { irregular } : {}) };
};

const verb = (noteId: string, entry: string, forms: WordForm[], over: Partial<TenseVerb> = {}): TenseVerb => ({ noteId, entry, meaning: `to ${entry}`, forms, ...over });

const tener = verb('tener', 'tener', [form('present · yo', ['tengo'], true), form('preterite · yo', ['tuve'], true), form('preterite · él', ['tuvo'], true), form('imperfect · yo', ['tenía']), form('perfect · participle', ['tenido'])]);
const hablar = verb('hablar', 'hablar', [form('present · yo', ['hablo']), form('preterite · yo', ['hablé']), form('preterite · él', ['habló'])]);
const ir = verb('ir', 'ir', [form('preterite · yo', ['fui'], true), form('preterite · él', ['fue'], true)]);
const ser = verb('ser', 'ser', [form('preterite · yo', ['fui'], true), form('preterite · él', ['fue'], true)]);
const poder = verb('poder', 'poder', [form('preterite · yo', ['pude'], true), form('preterite · ellos', ['pudieron'], true)]);

const rec = (noteId: string, key: string, correct: boolean, day: number): PracticeRecord => ({ noteId, key, correct, practicedAt: new Date(2026, 10, day, 12).toISOString() });

describe('the ladders', () => {
  it('name exactly the groups each language\'s Forms lines have', () => {
    for (const [language, ladder] of Object.entries(TENSE_LADDERS) as [Language, readonly string[]][]) {
      expect([...ladder].sort(), language).toEqual(formGroups(language).sort());
    }
    expect(Object.keys(TENSE_LADDERS).sort()).toEqual(Object.keys(FORM_LABELS).sort());
  });
  it('give each tense a stable id of its language', () => {
    expect(tenseStepId('es', 'present subjunctive')).toBe('tense-es-present-subjunctive');
    expect(tenseStepId('ja', 'te-form')).toBe('tense-ja-te-form');
  });
});

describe('askedForms', () => {
  it('are the forms of one tense, the ones its questions are made from', () => {
    expect(askedForms(tener, 'preterite').map((f) => f.key)).toEqual(['preterite · yo', 'preterite · él']);
    expect(askedForms(tener, 'preterite').map((f) => f.key)).toEqual(verbQuestions('es', tener, 'preterite').map((q) => q.key));
    expect(askedForms(hablar, 'imperfect')).toEqual([]);
  });

  it('never ask an adjective, or a noun for the word itself', () => {
    expect(askedForms({ ...hablar, adjective: true } as TenseVerb, 'present')).toEqual([]);
    const noun = verb('dom', 'dom', [form('nominative · singular', ['dom']), form('nominative · plural', ['domy'])]);
    expect(askedForms(noun, 'nominative').map((f) => f.key)).toEqual(['nominative · plural']);
  });
});

describe('verbQuestions', () => {
  it('asks a tense\'s lines by person, with the verb\'s other forms named', () => {
    const qs = verbQuestions('es', tener, 'preterite');
    expect(qs.map((q) => [q.person, q.answers, q.irregular])).toEqual([['yo', ['tuve'], true], ['él', ['tuvo'], true]]);
    expect(tenseGiven('tenía', qs[0])).toBe('imperfect · yo');
  });
  it('asks a perfect whole, with the helping verb for the person', () => {
    expect(verbQuestions('es', tener, 'perfect').map((q) => q.answers)).toEqual([['he tenido']]);
    const de = (entry: string, aux: string) => verbQuestions('de', verb(entry, entry, [form('perfect · participle', ['gegangen'])], { auxiliary: aux }), 'perfect')[0].answers[0];
    expect(de('gehen', 'sein')).toBe('ich bin gegangen');
    expect(de('machen', 'haben')).toBe('ich habe gegangen');
    expect(de('sich erholen', 'haben')).toBe('ich habe mich gegangen');
    const fr = (entry: string) => verbQuestions('fr', verb(entry, entry, [form('perfect · participle', ['x'])]), 'perfect')[0].answers[0];
    expect([fr('parler'), fr('aller'), fr('se lever')]).toEqual(['il a x', 'il est x', "il s'est x"]);
    expect(verbQuestions('nb', verb('vente', 'vente', [form('perfect · participle', ['ventet'])]), 'perfect')[0].answers).toEqual(['jeg har ventet']);
  });
  it('knows a reflexive Entry', () => {
    expect([isReflexive('es', 'levantarse'), isReflexive('es', 'base'), isReflexive('fr', "s'appeler"), isReflexive('de', 'sich freuen'), isReflexive('de', 'sichern')]).toEqual([true, false, true, true, false]);
  });
});

describe('tenseQuestions', () => {
  it('asks each of up to four verbs once, and only the tense asked', () => {
    const qs = tenseQuestions('es', 'preterite', [tener, hablar, ir, ser, poder], [], 4, seeded());
    expect(qs).toHaveLength(TENSE_QUESTIONS);
    expect(new Set(qs.map((q) => q.noteId)).size).toBe(TENSE_QUESTIONS);
    expect(qs.every((q) => q.key.startsWith('preterite · '))).toBe(true);
  });
  it('always asks a regular form where a verb has one', () => {
    for (let seed = 1; seed < 30; seed++) {
      const qs = tenseQuestions('es', 'preterite', [tener, hablar, ir, ser, poder], [], 4, seeded(seed));
      expect(qs.some((q) => !q.irregular), `seed ${seed}`).toBe(true);
    }
  });
  it('asks a form missed lately before the rest', () => {
    const history = [rec('poder', 'preterite · ellos', false, 10)];
    for (let seed = 1; seed < 10; seed++) {
      const qs = tenseQuestions('es', 'preterite', [tener, hablar, ir, ser, poder], history, 4, seeded(seed));
      expect(qs.some((q) => q.noteId === 'poder' && q.key === 'preterite · ellos'), `seed ${seed}`).toBe(true);
    }
  });
  it('leaves out the verbs the step asked lately while others are known', () => {
    const recent = ['tener|preterite · yo', 'ir|preterite · yo', 'ser|preterite · él'];
    for (let seed = 1; seed < 30; seed++) {
      const qs = tenseQuestions('es', 'preterite', [tener, hablar, ir, ser, poder], [], 4, seeded(seed), 2, recent);
      expect(qs.map((q) => q.noteId).sort(), `seed ${seed}`).toEqual(['hablar', 'poder']);
    }
  });
  it('asks a form missed lately even when its verb was asked lately', () => {
    const history = [rec('poder', 'preterite · ellos', false, 10)];
    const qs = tenseQuestions('es', 'preterite', [tener, hablar, ir, ser, poder], history, 4, seeded(), 4, ['poder|preterite · yo']);
    expect(qs.some((q) => q.noteId === 'poder' && q.key === 'preterite · ellos')).toBe(true);
  });
  it('asks a verb from each group, however few a group has', () => {
    const many = ['cantar', 'lavar', 'bailar', 'nadar', 'cocinar', 'saltar', 'ayudar', 'dibujar'].map((entry) => {
      const stem = entry.slice(0, -2);
      return verbOf(verbNote('es', entry, { present: ['o', 'as', 'a', 'amos', 'áis', 'an'].map((e) => stem + e).join(' ') }));
    });
    for (let seed = 1; seed < 30; seed++) {
      const asked = tenseQuestions('es', 'present', [...many, verbOf(SPANISH.barrer), verbOf(SPANISH.subir)], [], 4, seeded(seed)).map((q) => q.noteId);
      expect(asked, `seed ${seed}`).toEqual(expect.arrayContaining(['barrer', 'subir']));
    }
  });
  it('never asks a tense a verb hasn\'t been taught in', () => {
    const waiting = { ...hablar, untaught: new Set(['preterite']) };
    expect(tenseQuestions('es', 'preterite', [waiting], [], 4, seeded())).toEqual([]);
    expect(askedForms(waiting, 'present')).toHaveLength(1);
  });
  it('asks a second form of a verb when fewer verbs are known, and fewer questions when there are fewer forms', () => {
    const qs = tenseQuestions('es', 'preterite', [hablar], [], 4, seeded());
    expect(qs.map((q) => q.key).sort()).toEqual(['preterite · yo', 'preterite · él']);
    expect(tenseQuestions('es', 'future', [hablar], [], 4, seeded())).toEqual([]);
  });
});

describe('answering', () => {
  const q = verbQuestions('es', tener, 'preterite')[0];
  it('calls an accent slip almost and another form wrong', () => {
    expect(checkTense('tuve', q)).toBe('right');
    expect(checkTense('tenia', verbQuestions('es', tener, 'imperfect')[0])).toBe('almost');
    expect(checkTense('tenía', q)).toBe('wrong');
    expect(checkTense('túve', q)).toBe('almost');
  });
  it('accepts the preposition the entry ends with, typed after the form', () => {
    const internarse = { ...q, entry: 'internarse en', answers: ['se internaron'], otherForms: [{ text: 'se internan', name: 'present · ellos' }] };
    expect(checkTense('se internaron en', internarse)).toBe('right');
    expect(checkTense('Se internaron  EN', internarse)).toBe('right');
    expect(checkTense('se internaron', internarse)).toBe('right');
    expect(checkTense('se internan en', internarse)).toBe('wrong');
    expect(tenseGiven('se internan en', internarse)).toBe('present · ellos');
    // Only a preposition the entry itself ends with is ignored.
    expect(checkTense('se internaron en', { ...internarse, entry: 'internarse' })).toBe('wrong');
  });
  it('accepts the person the card shows, typed before the form', () => {
    const preter = { ...q, entry: 'prêter', person: 'il', answers: ['prête'], otherForms: [{ text: 'prêtes', name: 'present · tu' }] };
    expect(checkTense('il prête', preter)).toBe('right');
    expect(checkTense('Il  Prête', preter)).toBe('right');
    expect(checkTense('il prete', preter)).toBe('almost');
    expect(checkTense('il prêtes', preter)).toBe('wrong');
    expect(tenseGiven('il prêtes', preter)).toBe('present · tu');
    // Only the person the card shows is ignored.
    expect(checkTense('elle prête', preter)).toBe('wrong');
    const espérer = { ...preter, person: 'je', answers: ["j'espère"] };
    expect(checkTense("j'espère", espérer)).toBe('right');
    expect(checkTense('je espère', { ...espérer, answers: ['espère'] })).toBe('right');
    expect(checkTense("j'espère", { ...espérer, answers: ['espère'] })).toBe('right');
  });
  it('outlines Good for all right, Hard for a slip or one miss, Again for more', () => {
    expect(tenseRating(['right', 'right', 'right', 'right'])).toBe(3);
    expect(tenseRating(['right', 'almost', 'right', 'right'])).toBe(2);
    expect(tenseRating(['right', 'wrong', 'right', 'right'])).toBe(2);
    expect(tenseRating(['wrong', 'wrong', 'right', 'right'])).toBe(1);
    expect(tenseRating(['wrong'])).toBe(1);
    // With Hard turned off, a slip is still remembered (Good) and a miss is Again.
    expect(tenseRating(['right', 'almost'], false)).toBe(3);
    expect(tenseRating(['right', 'wrong'], false)).toBe(1);
  });
  it('keeps an almost as a right answer in the practice history', () => {
    const at = new Date(2026, 10, 11, 12);
    expect(tenseRecord(q, 'almost', 'túve', at)).toEqual({ noteId: 'tener', key: 'preterite · yo', correct: true, practicedAt: at.toISOString(), given: 'túve' });
  });
});

describe('tenseVerbs', () => {
  it("leaves out a verb whose only settled card is suspended", () => {
    const note = { id: 'v', deck: 'Español', model: 'Omnilanguage', tags: [], fields: { Entry: 'hablar', Language: 'spanish', Forms: 'present · yo: hablo' } };
    const card = { noteId: 'v', sched: { state: 2 as const, scheduledDays: 30 } };
    expect(tenseVerbs([note], [card], 'Español')).toHaveLength(1);
    expect(tenseVerbs([note], [{ ...card, suspended: true }], 'Español')).toHaveLength(0);
  });
});
