import { describe, expect, it } from 'vitest';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { CURRENCIES } from '../../src/tools/money';
import { FIRST_YEAR, LAST_YEAR } from '../../src/tools/date';
import { MAX_AGE, MAX_NUMBER, MIN_AGE, NUMBER_KINDS, randomQuestion } from '../../src/tools/number';
import { COUNTING, CURRENCY_OF, DATE_SAYERS, MONEY_SAYERS, NUMBER_SAYERS, studiedLanguages, TIME_SAYERS, TOOL_LANGUAGES, toolById, listLanguage, toolLanguage, toolLink, TOOLS } from '../../src/tools/tools';

describe('the Practice tools', () => {
  it('offers Telling the time in every app language but English, in the app order', () => {
    const time = toolById('time')!;
    expect(time.languages).toEqual(TOOL_LANGUAGES);
    expect(TOOL_LANGUAGES.every((l) => TIME_SAYERS[l])).toBe(true);
  });

  it('offers Saying dates and Counting money in every app language but English too', () => {
    expect(toolById('dates')!.languages).toEqual(TOOL_LANGUAGES);
    expect(toolById('money')!.languages).toEqual(TOOL_LANGUAGES);
    expect(TOOL_LANGUAGES.every((l) => DATE_SAYERS[l] && MONEY_SAYERS[l] && CURRENCIES[CURRENCY_OF[l]!])).toBe(true);
  });

  it('can say every amount in every currency, from the smallest step to the largest', () => {
    for (const l of TOOL_LANGUAGES) {
      const currency = CURRENCIES[CURRENCY_OF[l]!];
      const step = currency.minorStep || currency.minorPerMajor;
      for (const amount of [step, 100, 2100, 100000, 127750 - (127750 % step), 1000000]) {
        expect(MONEY_SAYERS[l]!(amount).everyday.text, `${l} ${amount}`).not.toBe('');
      }
    }
  });

  it('offers Numbers in every app language but English, and says every kind in each', () => {
    expect(toolById('numbers')!.languages).toEqual(TOOL_LANGUAGES);
    for (const l of TOOL_LANGUAGES) {
      for (const n of [0, 1, 11, 21, 100, 101, 1000, 1001, 21_000, 100_000, MAX_NUMBER]) {
        expect(NUMBER_SAYERS[l]!({ kind: 'number', n }).everyday.text, `${l} ${n}`).not.toBe('');
      }
      for (let n = FIRST_YEAR; n <= LAST_YEAR; n++) expect(NUMBER_SAYERS[l]!({ kind: 'year', n }).everyday.text, `${l} ${n}`).not.toBe('');
      for (let n = MIN_AGE; n <= MAX_AGE; n++) expect(NUMBER_SAYERS[l]!({ kind: 'age', n }).everyday.text, `${l} ${n}`).not.toBe('');
      for (const kind of NUMBER_KINDS) {
        for (let i = 0; i < 50; i++) expect(NUMBER_SAYERS[l]!(randomQuestion(kind, l)).everyday.text).not.toBe('');
      }
    }
  });

  it('offers Counting things where a number changes how a noun is said, Spanish and French aside', () => {
    expect(toolById('counting')!.languages).toEqual(TOOL_LANGUAGES.filter((l) => l !== 'es' && l !== 'fr'));
  });

  it('can count every noun up to 100, with at least two wrong choices for Pick', () => {
    for (const [l, counting] of Object.entries(COUNTING)) {
      counting!.nouns.forEach((_, noun) => {
        for (let n = 1; n <= 100; n++) {
          const answer = counting!.say(noun, n).everyday;
          const shown = (p: { text: string; roman?: string }) => (counting!.pickByReading && p.roman ? p.roman : p.text);
          const wrong = new Set(counting!.wrong(noun, n).map(shown).filter((t) => t !== shown(answer)));
          expect(answer.text, `${l} ${noun} ${n}`).not.toBe('');
          expect(wrong.size, `${l} ${noun} ${n}`).toBeGreaterThanOrEqual(2);
        }
      });
    }
  });

  it('offers Reading the script in Thai, Greek, Japanese and Russian, in the app order', () => {
    expect(toolById('script')!.languages).toEqual(TOOL_LANGUAGES.filter((l) => ['th', 'el', 'ja', 'ru'].includes(l)));
  });

  it('offers Writing by hand in the languages with a script of their own, in the app order', () => {
    expect(toolById('writing')!.languages).toEqual(TOOL_LANGUAGES.filter((l) => ['th', 'el', 'ja', 'ru'].includes(l)));
  });

  it('offers Which case in the languages with cases, in the app order', () => {
    expect(toolById('cases')!.languages).toEqual(TOOL_LANGUAGES.filter((l) => ['pl', 'ru', 'de', 'el'].includes(l)));
  });

  it('lists Production ear in every language, with no language menu of its own', () => {
    expect(toolById('ear')!.languages).toEqual(TOOL_LANGUAGES);
    expect(toolById('ear')!.anyLanguage).toBe(true);
    expect(TOOLS.filter((t) => t.anyLanguage).map((t) => t.id)).toEqual(['ear']);
  });

  it('leaves English out, which the app is already in', () => {
    expect(TOOL_LANGUAGES).not.toContain('en');
    expect(TOOL_LANGUAGES.length).toBe(LANGUAGE_ORDER.length - 1);
    expect(TOOLS.every((t) => !t.languages.includes('en'))).toBe(true);
  });

  it('has a distinct id for each tool', () => {
    expect(new Set(TOOLS.map((t) => t.id)).size).toBe(TOOLS.length);
    expect(toolById('nope')).toBeUndefined();
  });

  it("opens a link to Which word fits, which is no longer a tool of its own, as Similar words' In a sentence", () => {
    expect(toolById('contrast')).toBeUndefined();
    expect(TOOLS.map((t) => t.id)).not.toContain('contrast');
    const link = toolLink('contrast', { language: 'th', mode: 'ear' });
    expect(link?.tool.id).toBe('mixups');
    expect(link?.params).toEqual({ language: 'th', mode: 'sentence' });
    // Any other id opens its own tool with its parameters as given.
    expect(toolLink('mixups', { mode: 'ear' })).toEqual({ tool: toolById('mixups'), params: { mode: 'ear' } });
    expect(toolLink('nope', {})).toBeUndefined();
    expect(toolLink(undefined, {})).toBeUndefined();
  });

  it('opens in the language last practiced when the tool has it, else its first', () => {
    const tool = { ...toolById('time')!, languages: ['th' as const, 'pl' as const] };
    expect(toolLanguage(tool, 'pl')).toBe('pl');
    expect(toolLanguage(tool, 'ru')).toBe('th');
    expect(toolLanguage(tool, undefined)).toBe('th');
  });

  it('lists tools in the language last practiced, else the first tool language (never English)', () => {
    expect(listLanguage('pl', ['ru'])).toBe('pl');
    expect(listLanguage(undefined, [])).toBe(TOOL_LANGUAGES[0]);
    expect(listLanguage('en', [])).toBe(TOOL_LANGUAGES[0]);
    // Before one is chosen, the language the decks have most cards in.
    expect(listLanguage(undefined, ['es', 'pl'])).toBe('es');
    expect(listLanguage('en', ['pl'])).toBe('pl');
  });
});

describe('studiedLanguages', () => {
  it('lists the languages the decks are in, most cards first, counting a deck once with its subdecks', () => {
    const decks = [
      { deck: '👅 Languages', depth: 0, total: 900 },
      { deck: '👅 Languages::💈 Polski', depth: 1, total: 300 },
      { deck: '👅 Languages::💈 Polski::Tier 1', depth: 2, total: 100 },
      { deck: '👅 Languages::🌮 Español', depth: 1, total: 500 },
      { deck: '👅 Languages::🐟 Norsk', depth: 1, total: 100 },
      { deck: '👅 Languages::🗽 English', depth: 1, total: 50 },
      { deck: '🧠 Trivia', depth: 0, total: 2000 },
    ];
    expect(studiedLanguages(decks)).toEqual(['es', 'pl', 'nb']);
    expect(studiedLanguages([])).toEqual([]);
  });
});
