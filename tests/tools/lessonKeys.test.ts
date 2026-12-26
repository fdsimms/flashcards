import { describe, expect, it } from 'vitest';
import { adjectiveTense, inLesson, isAdjectives, isCaseForm, isPhrases, keyKind, lessonKind, lineKey, phraseCase, phraseTense, pl, rungOf, sg } from '../../src/tools/lessonKeys';

describe('what a lesson is on', () => {
  it('is a tense, a noun in one case and number, or a rung of the articles and adjectives', () => {
    expect([sg('genitive'), pl('genitive'), phraseTense('definite')]).toEqual(['genitive · singular', 'genitive · plural', 'phrases definite']);
    expect(['present', sg('genitive'), phraseTense('definite')].map((t) => [isCaseForm(t), isPhrases(t)])).toEqual([[false, false], [true, false], [false, true]]);
    expect(rungOf(phraseTense('definite'))).toBe('definite');
  });

  it("is an adjective's own forms on a rung of the same drill", () => {
    expect([adjectiveTense('negative'), rungOf(adjectiveTense('negative'))]).toEqual(['adjectives negative', 'negative']);
    expect([adjectiveTense('negative'), `${adjectiveTense('negative')} · past`, phraseTense('definite')].map(isAdjectives)).toEqual([true, false, false]);
    expect([lessonKind(adjectiveTense('negative')), keyKind('ja|adjectives negative|い')]).toEqual(['noun', 'noun']);
  });

  it("takes the lines of its tense, or a noun's one line", () => {
    const line = { key: 'genitive · plural', group: 'genitive' };
    expect([inLesson(line, pl('genitive')), inLesson(line, sg('genitive')), inLesson({ key: 'present · yo', group: 'present' }, 'present')]).toEqual([true, false, true]);
    expect([lineKey('present', 'yo'), lineKey(pl('genitive'), pl('genitive'))]).toEqual(['present · yo', 'genitive · plural']);
  });

  it("has a phrase's case in the number its rung is", () => {
    expect([phraseCase(phraseTense('plural'), 'dative'), phraseCase(phraseTense('singular'), 'dative'), phraseCase(phraseTense('weak'), 'dative')]).toEqual([pl('dative'), sg('dative'), sg('dative')]);
  });

  it('counts as a verb lesson or a noun lesson', () => {
    expect(['present', sg('genitive'), phraseTense('definite')].map(lessonKind)).toEqual(['verb', 'noun', 'noun']);
    expect(['es|present|ar', 'pl|genitive · singular|a', 'de|phrases definite|dative', 'es|future'].map(keyKind)).toEqual(['verb', 'noun', 'noun', 'verb']);
  });
});
