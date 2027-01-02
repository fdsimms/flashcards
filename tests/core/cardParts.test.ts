import { describe, expect, it } from 'vitest';
import { WORD_PART, askedLine, cardParts, cardScrolls, clampScroll, heldAfter, litPart } from '../../src/core/cardParts';
import { renderCard } from '../../src/core/cards';
import type { Note } from '../../src/core/types';
import { withReadingLine } from '../../src/reader/readingLines';
import { omniNote } from '../support/fixtures';

const parts = (over: Record<string, string>) => cardParts(renderCard(omniNote(over), 'reverse').back.blocks);
const labels = (over: Record<string, string>) => parts(over).map((p) => p.label);

describe("the parts of a card's answer", () => {
  it('names each part as the card heads it, the word first', () => {
    expect(labels({ Mnemonic: 'a hook', Notes: 'a note', Context: 'หนังสือดี', Etymology: 'from Sanskrit' })).toEqual(['Word', 'Mnemonic', 'Notes', 'Example', 'Etymology']);
  });

  it('keeps every block, in the order the card had them', () => {
    const blocks = renderCard(omniNote({ Mnemonic: 'a hook', Notes: 'a note', PartOfSpeech: 'noun', Classifier: 'เล่ม' }), 'reverse').back.blocks;
    expect(cardParts(blocks).flatMap((p) => p.blocks)).toEqual(blocks);
  });

  it('keeps what has no heading with the word: the chips, and the meaning on a forward card', () => {
    const [word] = cardParts(renderCard(omniNote({ PartOfSpeech: 'noun', Notes: 'a note' }), 'forward').back.blocks);
    expect(word.key).toBe(WORD_PART);
    expect(word.blocks.map((b) => b.role)).toEqual(expect.arrayContaining(['meaning', 'chips']));
  });

  it('puts two example sentences in one part, and names a line from a text or a show apart from them', () => {
    const example = { text: 'ก', role: 'example' as const };
    const blocks = [{ text: 'word', emphasis: true }, example, { text: 'a', role: 'exampleTranslation' as const }, example, { ...example, source: 'The Witcher' }];
    const line = { line: 'ข', title: 'At the market', english: 'b' } as Parameters<typeof withReadingLine>[1];
    const all = cardParts(withReadingLine(blocks, line, 'word'));
    expect(all.map((p) => p.label)).toEqual(['Word', 'Examples', 'Source', 'Reading']);
    expect(all[1].blocks).toHaveLength(3);
    expect(all[3].blocks).toHaveLength(2);
  });

  it('heads a note that is not a word with Answer, and its other fields with their names', () => {
    const note: Note = { ...omniNote(), model: 'Basic', fields: { Front: 'Capital of Peru?', Back: 'Lima', Hint: 'coast' } };
    expect(cardParts(renderCard(note, 'forward').back.blocks, false).map((p) => p.label)).toEqual(['Answer', 'Hint']);
  });

  it('has one part when there is only the word, so it gets no pills', () => {
    expect(cardParts([{ text: 'word', emphasis: true }])).toHaveLength(1);
  });
});

describe('the lit pill', () => {
  const tops = [{ key: 'word', top: 24 }, { key: 'notes', top: 300 }, { key: 'examples', top: 420 }, { key: 'reading', top: 900 }];
  const at = (y: number) => litPart(tops, { y, view: 500, content: 1200 });

  it('is the word at the top, also while the card is pulled past it', () => {
    expect(at(0)).toBe('word');
    expect(at(-60)).toBe('word');
  });

  it('follows the scroll, a part counting once it is near the top', () => {
    expect(at(200)).toBe('word');
    expect(at(240)).toBe('notes');
    expect(at(400)).toBe('examples');
  });

  it('is the last part at the end, which is too short to reach the top', () => {
    expect(at(700)).toBe('reading');
    expect(at(760)).toBe('reading');
  });

  it('does not depend on the order the parts were measured in', () => {
    expect(litPart([...tops].reverse(), { y: 240, view: 500, content: 1200 })).toBe('notes');
    expect(litPart([], { y: 0, view: 500, content: 1200 })).toBeUndefined();
  });

  it('stays on a tapped part while the card scrolls to it and once it is there, and lets go when the card moves off', () => {
    const tapped = { key: 'reading', target: 700, arrived: false };
    expect(heldAfter(tapped, 0)).toEqual(tapped);
    expect(heldAfter(tapped, 350)).toEqual(tapped);
    const there = heldAfter(tapped, 699.5);
    expect(there).toEqual({ ...tapped, arrived: true });
    expect(heldAfter(there, 700)).toBe(there);
    expect(heldAfter(there, 640)).toBeUndefined();
    expect(heldAfter(undefined, 640)).toBeUndefined();
  });

  it('counts a card as scrolling only when something is out of view', () => {
    expect(cardScrolls({ view: 500, content: 500 })).toBe(false);
    expect(cardScrolls({ view: 500, content: 502 })).toBe(false);
    expect(cardScrolls({ view: 500, content: 560 })).toBe(true);
    expect(cardScrolls({ view: 0, content: 560 })).toBe(false);
  });

  it('never scrolls past either end', () => {
    expect(clampScroll(-10, 500, 1200)).toBe(0);
    expect(clampScroll(884, 500, 1200)).toBe(700);
    expect(clampScroll(100, 500, 300)).toBe(0);
  });
});

describe('the question once it is answered', () => {
  const asked = (over: Record<string, string>, wanted?: string) => {
    const note = omniNote(over);
    return askedLine(note, 'reverse', renderCard(note, 'reverse', wanted).front);
  };

  it('keeps each sense of the meaning, and what went with it', () => {
    expect(asked({ Meaning: '1. to go home<br>2. to go (food)' })?.lines).toEqual(['1. to go home', '2. to go (food)']);
    expect(asked({ Meaning: 'to know', Sense: 'a person' })).toEqual({ lines: ['to know'], under: ['a person'] });
    expect(asked({ Meaning: 'to wait' }, 'Not: aguardar')?.under).toEqual(['Not: aguardar']);
  });

  it('keeps the meaning that waited behind a picture', () => {
    const line = asked({ Meaning: 'dog', Icon: '#fff M0,0H9Z' });
    expect(line?.pictures).toHaveLength(1);
    expect(line?.lines).toEqual(['dog']);
  });

  it('leaves out the forms and the aspect, which the answer shows', () => {
    const front = { blocks: [
      { text: 'Perfective', role: 'aspect' as const, aspect: 'perfective' as const },
      { text: 'to read', emphasis: true },
      { text: 'Plural: ___s', role: 'asks' as const },
    ] };
    expect(askedLine(omniNote(), 'reverse', front)).toEqual({ lines: ['to read'], under: [] });
  });

  it('leaves out what a sentence card asked, once it is answered', () => {
    const front = { blocks: [{ text: 'Listen', emphasis: true, icon: 'speaker.wave.2.fill' as const }, { text: 'What does the sentence mean?', role: 'ask' as const, askOnly: true }] };
    expect(askedLine(omniNote(), 'audio', front)).toEqual({ icon: 'speaker.wave.2.fill', lines: ['Listen'], under: [] });
  });

  it('is only for a card whose front is not the word itself', () => {
    const note = omniNote();
    expect(askedLine(note, 'forward', renderCard(note, 'forward').front)).toBeUndefined();
    const basic: Note = { ...note, fields: { Front: 'q', Back: 'a' } };
    expect(askedLine(basic, 'reverse', renderCard(basic, 'reverse').front)).toBeUndefined();
  });
});
