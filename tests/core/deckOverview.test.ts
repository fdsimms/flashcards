import { describe, expect, it } from 'vitest';
import { makeCards } from '../../src/core/cards';
import { buriedInDeck, deckDescriptionText } from '../../src/core/deckOverview';
import type { Card } from '../../src/core/types';
import { NOW, omniNote } from '../support/fixtures';

describe("a deck's description", () => {
  it('reads Anki\'s HTML as plain text, keeping its lines', () => {
    expect(deckDescriptionText('Verbs from <b>Ćwiczenia</b>, chapter 4.<br>Aspect pairs&nbsp;start together &amp; stay so.<div>Last line</div>'))
      .toBe('Verbs from Ćwiczenia, chapter 4.\nAspect pairs start together & stay so.Last line');
    expect(deckDescriptionText('<p>One</p><p>Two</p>')).toBe('One\nTwo');
    expect(deckDescriptionText('# Markdown stays\n- as written')).toBe('# Markdown stays\n- as written');
    expect(deckDescriptionText(undefined)).toBe('');
  });

  it('reads a numeric character reference in decimal or hex, and leaves one that names no character', () => {
    expect(deckDescriptionText('L&#39;été, l&#x27;hiver &#X2192; &#128512;')).toBe("L'été, l'hiver → 😀");
    expect(deckDescriptionText('&#xZZ; &#99999999; &#0; &unknown; Q&A;')).toBe('&#xZZ; &#99999999; &#0; &unknown; Q&A;');
  });
});

describe('what Unbury brings back', () => {
  const H = 4;
  const polski = { ...omniNote(), id: 'p1', deck: 'Polski::Verbs' };
  const thai = { ...omniNote(), id: 't1', deck: 'Thai' };
  const today = new Date(2026, 10, 11, 9).toISOString();
  const earlier = new Date(2026, 10, 10, 9).toISOString();
  const [p] = makeCards(polski, NOW);
  const [t] = makeCards(thai, NOW);

  it("takes the deck's and its subdecks' cards buried today, and a card studied in a filtered deck of it", () => {
    const cards: Card[] = [
      { ...p, id: 'p:a', buriedAt: today },
      { ...p, id: 'p:b', buriedAt: earlier }, // Anki has unburied it at the day's start
      { ...p, id: 'p:c', buriedAt: today, suspended: true },
      { ...p, id: 'p:d', buriedAt: today, retired: true },
      { ...t, id: 't:a', buriedAt: today },
      { ...t, id: 't:b', buriedAt: today, filteredDeck: 'Polski::Cram' },
    ];
    expect(buriedInDeck('Polski', [polski, thai], cards, NOW, H).map((c) => c.id)).toEqual(['p:a', 't:b']);
    expect(buriedInDeck('Thai', [polski, thai], cards, NOW, H).map((c) => c.id)).toEqual(['t:a', 't:b']);
  });
});
