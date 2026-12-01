import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { LANGUAGE_ORDER } from '../../src/reader/languages';
import { languageOfDeck } from '../../src/tools/skills';
import { frameCatalogGroups, grammarCatalogGroups, skillCatalog } from '../../src/tools/skillCatalog';
import { applyUserFrames, parseUserFrames } from '../../src/tools/userFrames';

const FILE = join(__dirname, '..', '..', 'server', 'mcp', 'franki_mcp', 'skill_catalog.json');
const text = () => `${JSON.stringify(skillCatalog(), null, 1)}\n`;

// The frames cards the server builds are held to these (server/mcp/tests/test_skills.py runs the same file).
const VECTORS = join(__dirname, '..', 'fixtures', 'skill-frame-vectors.json');

/**
 * Saved `frankiFrames` values, as the collection holds them: none; and a learner's own frames with every case a card's
 * sides turn on (a language the app has no frames in, a pattern given to one of the app's frames in a language that
 * lacks it and in place of one with its own English and slot, a title an earlier frame has, HTML to escape, English, and
 * one the app leaves out as invalid).
 */
const CASES: { name: string; frames: unknown }[] = [
  { name: 'none', frames: null },
  {
    name: 'learner',
    frames: {
      frames: [
        {
          id: 'u-i-often-think-of', theme: 'people', english: 'I often think of {}.', slot: ['person'], kind: 'statement',
          patterns: { ru: { text: 'Я часто думаю о _', roman: 'Ya chasto dumayu o _' }, th: { text: 'คิดถึง_บ่อย', roman: 'khít thʉ̌ng _ bɔ̀i' } },
        },
        { id: 'u-can-i-have-any', theme: 'order', english: 'Can I have any {}?', slot: ['food', 'thing'], kind: 'statement', patterns: { th: { text: 'ต้องการ_', roman: 'dtɔ̂ng gaan _' } } },
        { id: 'u-salt-and', theme: 'order', english: 'Salt & {} <please>.', slot: ['food'], kind: 'question', patterns: { pl: { text: 'Sól & _ <proszę>' }, en: { text: 'Salt & _, please.' } } },
        // Practice for a grammar point: Russian has no point cards of the app's, so this one is the learner's alone, with a later sentence beside it.
        { id: 'u-he-already', theme: 'grammar', english: 'He has already {}.', slot: ['action'], kind: 'statement', verb: true, inflect: 'participle', patterns: { ru: { text: 'Он уже _', roman: 'On uzhe _', form: 'past · он', point: 'ru.past' } } },
        { id: 'u-she-didnt', theme: 'grammar', english: "She didn't {}.", slot: ['action'], kind: 'statement', verb: true, patterns: { ru: { text: 'Она не _', roman: 'Ona ne _', form: 'past · она', point: 'ru.past', later: true } } },
        // A later sentence alone gives its point no card, so it stays a frame of its own; and one more plain sentence for a point the app has.
        { id: 'u-would-you', theme: 'grammar', english: 'Would you {}?', slot: ['action'], kind: 'question', verb: true, patterns: { ru: { text: 'Ты бы _?', roman: 'Ty by _?', form: 'past · он', point: 'ru.conditional', later: true }, de: { text: 'Ich darf _', english: 'I may {}.', point: 'de.modals' } } },
        // A point of another language, and a form the language's notes don't have: left out.
        { id: 'u-wrong-point', theme: 'grammar', english: 'I will {}.', slot: ['action'], kind: 'statement', patterns: { ru: { text: 'Я буду _', roman: 'Ya budu _', point: 'pl.future' } } },
        { id: 'u-wrong-form', theme: 'grammar', english: 'I did {}.', slot: ['action'], kind: 'statement', patterns: { th: { text: 'ทำ_', roman: 'tham _', form: 'past · ich' } } },
        { id: 'u-broken', theme: 'nope', english: 'Broken {}.', slot: ['thing'], kind: 'statement', patterns: { pl: { text: 'Zepsuty _' } } },
      ],
      patterns: {
        'go-to': { ru: { text: 'Я хочу пойти в _', roman: 'Ya khochu poyti v _' } },
        'need': { th: { text: 'อยากได้_', roman: 'yàak dâai _', english: 'I would like {}.', slot: ['food'] } },
      },
    },
  },
];

const vectors = () => {
  const out = CASES.map(({ name, frames }) => {
    applyUserFrames(parseUserFrames(frames).frames);
    const groups = Object.fromEntries(LANGUAGE_ORDER.map((l) => [l, [...grammarCatalogGroups(l), ...frameCatalogGroups(l)]]).filter(([, g]) => g.length));
    applyUserFrames();
    return { name, frames, groups };
  });
  return `${JSON.stringify({ cases: out }, null, 1)}\n`;
};

describe("the skill catalog the MCP's daily job reads", () => {
  afterEach(() => applyUserFrames());

  // `npm run catalog:skills` sets this and rewrites the files.
  if (process.env.UPDATE_SKILL_CATALOG) {
    it('is rewritten', () => {
      writeFileSync(FILE, text());
      writeFileSync(VECTORS, vectors());
    });
  }

  it('is the one skills.ts makes now (run `npm run catalog:skills` after changing a skill)', () => {
    expect(readFileSync(FILE, 'utf8')).toBe(text());
  });

  it('is the same every time it is made', () => {
    expect(text()).toBe(text());
  });

  it("gives each example deck the language the app's skill cards read from it", () => {
    // The MCP's test runs its own reading against the same examples (test_skills.py).
    for (const [deck, language] of skillCatalog().deckExamples) {
      const app = languageOfDeck(deck)?.language ?? null;
      expect(language, deck).toBe(app && skillCatalog().languages[app] ? app : null);
    }
  });

  it('has the frames cards skillDrafts writes, the learner\'s own included (run `npm run catalog:skills` after changing one)', () => {
    expect(readFileSync(VECTORS, 'utf8')).toBe(vectors());
  });

  it('covers in its vectors what the learner case is there for', () => {
    const learner = JSON.parse(vectors()).cases[1].groups;
    const fronts = (l: string) => learner[l].flatMap((g: { notes: { front: string }[] }) => g.notes.map((n) => n.front)).join('\n');
    expect(fronts('ru')).toContain('I often think of ___');
    expect(fronts('ru')).toContain('I want to go to ___');
    expect(fronts('th')).toContain('Sentence frames: Can I have any ___?');
    expect(fronts('th')).toContain('I would like ___.');
    expect(fronts('pl')).toContain('Salt &amp; ___ &lt;please&gt;.');
    expect(fronts('pl')).not.toContain('Broken');
    expect(fronts('en')).toContain('Salt &amp; ___');
    // A point the learner's frame names gets a card, with its plain pattern on the back and not its later one.
    const grammar = (l: string) => learner[l].find((g: { id: string }) => g.id === 'grammar')?.notes ?? [];
    expect(grammar('ru').map((n: { front: string }) => n.front)).toEqual([expect.stringContaining('Russian · Grammar: Past tense')]);
    expect(grammar('ru')[0].back).toContain('Он уже ___');
    expect(grammar('ru')[0].back).not.toContain('Она не');
    expect(grammar('ru')[0].tags).toContain('skill::drill::grammar-ru.past');
    // Its two frames have no card of their own; the later sentence of a point with no card does, and so the theme is there.
    expect(fronts('ru')).not.toContain('He has already');
    expect(fronts('ru')).not.toContain("She didn't");
    expect(fronts('ru')).toContain('Would you ___?');
    // A sentence added to a point the app has joins that point's card.
    expect(grammar('de').find((n: { tags: string[] }) => n.tags.includes('skill::drill::grammar-de.modals')).back).toContain('Ich darf ___');
    expect(fronts('de')).not.toContain('I may');
    expect(JSON.stringify(learner)).not.toContain('Я буду');
    expect(JSON.stringify(learner)).not.toContain('I did');
  });
});
