import { describe, expect, it } from 'vitest';
import type { Language } from '../../src/reader/api';
import { adjectiveRungsOf } from '../../src/tools/adjectiveDrills';
import { CASE_LADDERS } from '../../src/tools/caseCards';
import { isPhrases, phraseTense } from '../../src/tools/lessonKeys';
import { PHRASE_GROUPS, phraseRung } from '../../src/tools/phraseGroups';
import { groupTitle } from '../../src/tools/verbTables';

const every = Object.entries(PHRASE_GROUPS).flatMap(([language, rungs]) => Object.entries(rungs!).map(([tense, groups]) => ({ language: language as Language, tense, groups })));
/** A table's row, a case at a time: "der Mann" is "der" in it, with the noun only where it changes. */
const row = (language: Language, rung: string, head: string) =>
  Object.fromEntries(Object.entries(phraseRung(language, phraseTense(rung))!.rows.find((r) => r.head === head)!.forms).map(([kase, lines]) => [kase, lines.join(' ')]));

describe('the lessons on articles and adjectives', () => {
  it('are a case each, in the order its language teaches them, for every card that asks them', () => {
    for (const { language, tense, groups } of every) {
      expect(isPhrases(tense)).toBe(true);
      const cases = language === 'de' ? ['accusative', 'dative', 'genitive'] : CASE_LADDERS[language]!.filter((k) => !['nominative', 'vocative'].includes(k));
      expect(groups.map((g) => g.id), `${language} ${tense}`).toEqual(cases);
    }
    expect(Object.keys(PHRASE_GROUPS.de!)).toEqual(['definite', 'indefinite', 'weak', 'mixed', 'strong'].map(phraseTense));
    for (const language of ['pl', 'ru', 'el'] as const) expect(Object.keys(PHRASE_GROUPS[language]!).sort()).toEqual(adjectiveRungsOf(language).map((r) => phraseTense(r.rung)).sort());
  });

  it('have a table with every case they teach', () => {
    for (const { language, tense, groups } of every) for (const { head, forms } of phraseRung(language, tense)!.rows) {
      for (const kase of ['nominative', ...groups.map((g) => g.id)]) expect(forms[kase]?.every(Boolean), `${language} ${tense} ${head} ${kase}`).toBe(true);
    }
  });

  it('are headed by their case', () => {
    const title = (language: Language, rung: string, id: string) => { const tense = phraseTense(rung); return groupTitle(language, tense, PHRASE_GROUPS[language]![tense].find((g) => g.id === id)!); };
    expect([title('de', 'definite', 'dative'), title('pl', 'singular', 'genitive'), title('pl', 'plural', 'genitive')]).toEqual(['Dative: der, die, das', 'Genitive: adjectives', 'Genitive plural: adjectives']);
  });
});

describe('the German tables', () => {
  it('have the articles, and the noun where it changes', () => {
    expect(row('de', 'definite', 'masculine')).toEqual({ nominative: 'der', accusative: 'den', dative: 'dem', genitive: 'des Mannes' });
    expect(row('de', 'definite', 'feminine')).toEqual({ nominative: 'die', accusative: 'die', dative: 'der', genitive: 'der' });
    expect(row('de', 'definite', 'neuter')).toEqual({ nominative: 'das', accusative: 'das', dative: 'dem', genitive: 'des Kindes' });
    expect(row('de', 'definite', 'plural')).toEqual({ nominative: 'die', accusative: 'die', dative: 'den Kindern', genitive: 'der' });
    expect(row('de', 'indefinite', 'plural')).toEqual({ nominative: 'keine', accusative: 'keine', dative: 'keinen Kindern', genitive: 'keiner' });
  });

  it('have the adjective endings of all three kinds', () => {
    expect(row('de', 'weak', 'masculine')).toEqual({ nominative: 'der alte', accusative: 'den alten', dative: 'dem alten', genitive: 'des alten Mannes' });
    expect(row('de', 'mixed', 'neuter')).toEqual({ nominative: 'ein altes', accusative: 'ein altes', dative: 'einem alten', genitive: 'eines alten Kindes' });
    expect(row('de', 'strong', 'masculine')).toEqual({ nominative: 'frischer', accusative: 'frischen', dative: 'frischem', genitive: 'frischen Fisches' });
    expect(row('de', 'strong', 'plural')).toEqual({ nominative: 'frische', accusative: 'frische', dative: 'frischen Eiern', genitive: 'frischer' });
  });
});

it('has no table for a verb or a noun', () => {
  expect([phraseRung('de', 'present'), phraseRung('pl', 'genitive · singular'), phraseRung('es', phraseTense('definite'))]).toEqual([undefined, undefined, undefined]);
});
