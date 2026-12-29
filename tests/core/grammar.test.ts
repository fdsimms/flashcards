import { describe, expect, it } from 'vitest';
import { exampleParts, explanationBlocks, explanationParagraphs, GRAMMAR_POINTS, grammarPoint, grammarPointForForms, grammarPointsFor, markPieces, parseWrittenPoints, setWrittenPoints, type GrammarLanguage } from '../../src/core/grammar';
import type { Language } from '../../src/reader/api';
import { frameSaying } from '../../src/tools/frames';
import { framesOfPoint } from '../../src/tools/grammarCards';
import { GRAMMAR_STEPS } from '../../src/tools/skills';
import { SAID_AS } from '../support/saidAs';

// The catalog's languages are Read & Listen's: tsc fails here if one list gains a language the other hasn't.
type Same<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false;
const sameLanguages: Same<GrammarLanguage, Language> = true;
const LANGUAGES: GrammarLanguage[] = ['th', 'es', 'de', 'fr', 'ru', 'el', 'pl', 'nb', 'ja', 'en'];

describe('the grammar catalog', () => {
  it('gives every point a unique id in its own language, a name and a note', () => {
    expect(sameLanguages).toBe(true);
    const ids = GRAMMAR_POINTS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of GRAMMAR_POINTS) {
      expect(LANGUAGES).toContain(p.language);
      expect(p.id.startsWith(`${p.language}.`)).toBe(true);
      expect(p.name.trim()).not.toBe('');
      expect(p.note.trim()).not.toBe('');
      expect(p.example.trim()).not.toBe('');
      // The note is what the point does; its examples are in `example`, not after a colon.
      expect(p.note).not.toContain(':');
      // Shown on the Grammar screen and in the reader.
      expect(`${p.name} ${p.note} ${p.example}`).not.toContain('—');
    }
  });

  it('gives a JLPT level of 1 to 5 to every Japanese point and to no other language', () => {
    for (const p of GRAMMAR_POINTS) {
      if (p.language === 'ja') expect([1, 2, 3, 4, 5]).toContain(p.jlpt);
      else expect(p.jlpt).toBeUndefined();
    }
  });

  it('has points for every language but English, which the learner already reads', () => {
    for (const language of LANGUAGES.filter((l) => l !== 'en')) expect(grammarPointsFor(language).length).toBeGreaterThan(0);
  });

  it('links a Forms group to one point at most in each language', () => {
    for (const language of LANGUAGES) {
      const groups = grammarPointsFor(language).flatMap((p) => p.forms.map((f) => f.toLocaleLowerCase()));
      expect(new Set(groups).size).toBe(groups.length);
    }
  });
});

describe('what a point is built on', () => {
  it("names other points of its language, taught earlier, both by level and in the order the cards come", () => {
    const place = new Map(GRAMMAR_STEPS.map((s, i) => [s.point, i]));
    for (const p of GRAMMAR_POINTS) for (const need of p.needs) {
      expect(grammarPoint(need)?.language, `${p.id} needs ${need}`).toBe(p.language);
      expect(grammarPoint(need)!.level!, `${p.id} needs ${need}`).toBeLessThan(p.level!);
      // A point whose own comes after it would wait for it while it waits for the point, and neither would start.
      if (place.has(p.id) && place.has(need)) expect(place.get(need)!, `${p.id} needs ${need}`).toBeLessThan(place.get(p.id)!);
    }
    expect(grammarPoint('el.tha')!.needs).toEqual(['el.past']);
    expect(grammarPoint('el.past')!.needs).toEqual([]);
  });
});

describe("the words a point's sentences are said with", () => {
  it('are each in one of them, so a lesson waits for no word it never asks', () => {
    for (const p of GRAMMAR_POINTS) for (const w of p.words) {
      // A pattern with words of its own ("Мне холодно") says those too, and one that agrees with its word (Norwegian's den and det) says each gender's.
      const said = framesOfPoint(p.language as Language, p.id, false).flatMap((f) => { const { pattern } = frameSaying(p.language as Language, f)!; return [pattern.text, ...(pattern.names ?? []).map((n) => n.text), ...Object.values(pattern.genders ?? {}).map((g) => g?.text ?? '')]; });
      expect(said.some((t) => t.toLowerCase().includes((SAID_AS[w] ?? w).toLowerCase())), `${p.id} ${w}`).toBe(true);
      const shown = [...p.explanation.toLowerCase().matchAll(/\*\*([^*]+)\*\*/g)].map((m) => m[1]);
      expect(shown.some((t) => t.includes(w.toLowerCase())), `${p.id} ${w}`).toBe(true);
    }
    expect(grammarPoint('th.location')!.words).toEqual(['ใน', 'บน', 'ใต้']);
    expect(grammarPoint('th.to_be')!.words).toEqual([]);
  });
});

describe('grammarPointForForms', () => {
  it("finds the point a Forms group is, in the note's language", () => {
    expect(grammarPointForForms('es', 'preterite')?.id).toBe('es.preterite');
    expect(grammarPointForForms('es', 'present subjunctive')?.id).toBe('es.present_subjunctive');
    expect(grammarPointForForms('pl', 'past')?.id).toBe('pl.past');
    expect(grammarPointForForms('ru', 'past')?.id).toBe('ru.past');
  });

  it('matches a hand-written group whatever its case or spacing', () => {
    expect(grammarPointForForms('es', ' Preterite ')?.id).toBe('es.preterite');
  });

  it('finds nothing for a group no point covers, or a language with no points', () => {
    expect(grammarPointForForms('es', 'pluperfect')).toBeUndefined();
    expect(grammarPointForForms('pl', 'preterite')).toBeUndefined();
    expect(grammarPointForForms('it', 'past')).toBeUndefined();
  });
});

describe("each point's page", () => {
  it('has an explanation for every point, with marked words and no em dashes, as it is shown', () => {
    for (const p of GRAMMAR_POINTS) {
      expect(p.explanation.trim(), p.id).not.toBe('');
      expect(p.explanation, p.id).not.toContain('\u2014');
      expect(p.explanation.split('**').length % 2, `${p.id} has an unclosed **`).toBe(1);
      expect(explanationParagraphs(p.explanation).some((para) => para.some((run) => run.language)), p.id).toBe(true);
    }
  });

  it('relates a point only to other points in its own language', () => {
    for (const p of GRAMMAR_POINTS) {
      for (const id of p.related) {
        expect(id, p.id).not.toBe(p.id);
        expect(grammarPoint(id)?.language, `${p.id} -> ${id}`).toBe(p.language);
      }
    }
  });

  it('splits an explanation into paragraphs and marks the words in the language', () => {
    expect(explanationParagraphs('Say **hola**, "hello".\n\n**Adiós** is "bye".')).toEqual([
      [{ text: 'Say ', language: false }, { text: 'hola', language: true }, { text: ', "hello".', language: false }],
      [{ text: 'Adiós', language: true }, { text: ' is "bye".', language: false }],
    ]);
    expect(grammarPoint('es.preterite')?.related).toEqual(['es.imperfect', 'es.present_perfect']);
    expect(grammarPoint('es.nope')).toBeUndefined();
  });
});

describe("a point's example on its page", () => {
  const parts = (language: GrammarLanguage, example: string, written?: boolean) => exampleParts({ language, example, written });

  it('puts the English under the words it translates', () => {
    expect(parts('th', "ไปนะ, I'm off, okay?")).toEqual([{ text: 'ไปนะ', english: "I'm off, okay?", playable: true }]);
    expect(parts('el', "θα πάω, I'll go; θα ήθελα, I'd like")).toEqual([
      { text: 'θα πάω', english: "I'll go", playable: true },
      { text: 'θα ήθελα', english: "I'd like", playable: true },
    ]);
    expect(parts('pl', 'Skąd pani jest?, where are you from?')).toEqual([{ text: 'Skąd pani jest?', english: 'where are you from?', playable: true }]);
  });

  it('keeps an example with no English whole', () => {
    expect(parts('es', 'hablé, comió, fueron')).toEqual([{ text: 'hablé, comió, fueron', playable: true }]);
    expect(parts('ja', '行きます, 食べました')).toEqual([{ text: '行きます, 食べました', playable: true }]);
    expect(parts('pl', 'Dziękuję, mamo!, Cześć, Aniu!')).toEqual([{ text: 'Dziękuję, mamo!, Cześć, Aniu!', playable: true }]);
    expect(parts('ru', 'он читал; она пошла')).toEqual([{ text: 'он читал; она пошла', playable: true }]);
  });

  it("isn't read aloud where it may hold English", () => {
    expect(parts('de', 'kann, muss + infinitive')).toEqual([{ text: 'kann, muss + infinitive', playable: false }]);
    expect(parts('es', 'llevo dos años, I have been here two years', true)).toEqual([{ text: 'llevo dos años, I have been here two years', playable: false }]);
    expect(parts('ru', 'он or она')).toEqual([{ text: 'он or она', playable: false }]);
  });

  it('reads no English in the voice of a language with its own script', () => {
    for (const p of GRAMMAR_POINTS.filter((x) => ['th', 'ru', 'el', 'ja'].includes(x.language))) {
      for (const part of exampleParts(p)) expect(part.playable && /[a-z]/i.test(part.text), p.id).toBe(false);
    }
  });
});

describe('points Claude wrote', () => {
  const sent = [
    { id: 'th.c1', language: 'th', name: 'ให้ (let)', note: 'Letting someone', example: 'แม่ให้ฉันไป', explanation: '**ให้** ...', related: [], level: 11, word_named: true },
    { id: 'th.ever', language: 'th', name: 'Not this', note: 'x', example: 'x' }, // a catalog id
    { id: 'xx.c1', language: 'xx', name: 'Nope', note: 'x', example: 'x' }, // no such language
    { name: 'No id' },
  ];

  it('reads only well-formed points in a known language', () => {
    expect(parseWrittenPoints(sent).map((p) => p.id)).toEqual(['th.c1', 'th.ever']);
    expect(parseWrittenPoints(null)).toEqual([]);
  });

  it('puts them beside the catalog, never in place of a catalog point', () => {
    setWrittenPoints(parseWrittenPoints(sent));
    expect(grammarPoint('th.c1')).toMatchObject({ name: 'ให้ (let)', written: true, wordNamed: true, forms: [] });
    expect(grammarPoint('th.ever')?.name).toBe('เคย (have ever)');
    expect(grammarPointsFor('th').at(-1)?.id).toBe('th.c1');
    setWrittenPoints([]);
    expect(grammarPoint('th.c1')).toBeUndefined();
  });
});

describe('explanationBlocks', () => {
  it('reads lines starting with > as examples, marking what the lesson is about', () => {
    expect(explanationBlocks("> Piję kaw**ę**. = I'm drinking coffee.")).toEqual([
      { kind: 'examples', examples: [{ said: [{ text: 'Piję kaw', marked: false }, { text: 'ę', marked: true }, { text: '.', marked: false }], english: "I'm drinking coffee." }] },
    ]);
    expect(explanationParagraphs('> Piję kaw**ę**. = Coffee.')).toEqual([[{ text: 'Piję kawę.', language: true }]]);
  });

  it("cuts an example's words where the marked part starts", () => {
    const said = [{ text: 'Piję kaw', marked: false }, { text: 'ę', marked: true }];
    expect(markPieces(said, ['Piję', ' ', 'kawę'])[2]).toEqual([{ text: 'kaw', marked: false }, { text: 'ę', marked: true }]);
  });

  const text = 'Intro with **mot**.\n\n## How it\'s formed\n\n| | Ending | parler |\n|---|---|---|\n| je | **-ais** | parl**ais** |\n| il | **-ait** | parl**ait** |\n\nAfter.';

  it('reads text, a heading and a table in order', () => {
    expect(explanationBlocks(text).map((b) => b.kind)).toEqual(['text', 'heading', 'table', 'text']);
    expect(explanationBlocks(text)[1]).toEqual({ kind: 'heading', text: "How it's formed" });
  });

  it('gives a table its header, its rows and the marked ending in each cell, and skips the rule line', () => {
    const table = explanationBlocks(text).find((b) => b.kind === 'table');
    if (table?.kind !== 'table') throw new Error('no table');
    expect(table.table.head.map((cell) => cell.map((r) => r.text).join(''))).toEqual(['', 'Ending', 'parler']);
    expect(table.table.rows).toHaveLength(2);
    expect(table.table.rows[0][2]).toEqual([{ text: 'parl', language: false }, { text: 'ais', language: true }]);
  });

  it('leaves headings and tables out of the paragraphs the glosses read', () => {
    expect(explanationParagraphs(text)).toEqual([[{ text: 'Intro with ', language: false }, { text: 'mot', language: true }, { text: '.', language: false }], [{ text: 'After.', language: false }]]);
  });

  it('gives the French imperfect a table with a row for each person', () => {
    const table = explanationBlocks(grammarPoint('fr.imperfect')!.explanation).find((b) => b.kind === 'table');
    if (table?.kind !== 'table') throw new Error('no table');
    expect(table.table.rows).toHaveLength(6);
    expect(new Set([table.table.head.length, ...table.table.rows.map((r) => r.length)])).toEqual(new Set([5]));
  });

  it('keeps every table in the catalog as wide as its header', () => {
    let tables = 0;
    for (const p of GRAMMAR_POINTS) {
      for (const block of explanationBlocks(p.explanation)) {
        if (block.kind !== 'table') continue;
        tables++;
        expect(block.table.rows.length, p.id).toBeGreaterThan(1);
        for (const row of block.table.rows) expect(row.length, `${p.id}: ${row.map((c) => c.map((r) => r.text).join('')).join(' | ')}`).toBe(block.table.head.length);
      }
    }
    expect(tables).toBeGreaterThan(50);
  });
});
