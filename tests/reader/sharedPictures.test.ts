import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { Note } from '../../src/core/types';
import type { QueuedNote } from '../../src/reader/api';
import { createNoteQueueStore } from '../../src/reader/noteQueueStore';
import { isAdjective } from '../../src/core/nounAnswer';
import { sharedPictures, thingOf, withPictures } from '../../src/reader/sharedPictures';
import { omniNote } from '../support/fixtures';

const HOODIE = '#e0604e~2.4 M10,10H110V110Z|~3 M40,10V60';
const MINE = '#4fa35a~2.4 M30,30H90V90Z';
const card = (deck: string, Entry: string, Meaning: string, Icon = HOODIE): Note => ({ ...omniNote({ Entry, Meaning, Icon }), id: `${deck} ${Entry}`, deck: `Languages::${deck}` });
const queued = (over: Partial<QueuedNote> = {}, Icon = MINE, Meaning = 'hoodie'): QueuedNote => ({ id: 1, language: 'pl', deck: 'Languages::Polski', entry: 'bluza z kapturem', meaning: '', state: 'ready', fields: { Meaning, ...(Icon ? { Icon } : {}) }, error: '', ...over });
const picture = (q: QueuedNote, ...notes: Note[]) => sharedPictures([q], notes).get(q.id);

describe('one picture for a thing in every language', () => {
  it("is the one on another language's card with the same first meaning", () => {
    expect(picture(queued(), card('Español', 'sudadera', 'a hoodie; sweatshirt'))).toBe(HOODIE);
    expect(picture(queued({}, MINE, 'the <b>Hoodie</b>, sweatshirt'), card('Español', 'sudadera', 'hoodie'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'sudadera', 'hoodie'), card('Deutsch', 'Kapuzenpulli', 'hoodie', MINE))).toBe(HOODIE);
  });

  it('is found by the first of several numbered meanings', () => {
    expect(picture(queued({}, MINE, '1. hoodie<br>2. sweatshirt'), card('Español', 'sudadera', 'hoodie'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'sudadera', '1. a hoodie<br>2. sweatshirt'))).toBe(HOODIE);
    expect(picture(queued(), card('Español', 'chaqueta', '1. jacket<br>2. hoodie'))).toBeUndefined();
  });

  it("is the one of its own meaning on a card with a picture for each", () => {
    const both = card('Ελληνικά', 'αγώνας', '1. match<br>2. struggle', `${HOODIE};${MINE}`);
    expect(picture(queued({}, MINE, 'struggle'), both)).toBe(MINE);
    expect(picture(queued({}, MINE, 'match'), both)).toBe(HOODIE);
    // A queued word with a picture for each keeps them.
    expect(picture(queued({}, `${MINE};${MINE}`, 'match'), both)).toBeUndefined();
  });

  it('goes by the word itself in English', () => {
    expect(picture(queued(), card('English', 'hoodie', 'a sweater with a hood'))).toBe(HOODIE);
    expect(picture(queued({ language: 'en', deck: 'Languages::English', entry: 'hoodie' }, MINE, 'a sweater with a hood'), card('Español', 'sudadera', 'hoodie'))).toBe(HOODIE);
  });

  it("isn't another thing's: a later meaning, one narrowed by a bracket, or a value that's no picture", () => {
    expect(picture(queued(), card('Español', 'chaqueta', 'jacket; hoodie'))).toBeUndefined();
    expect(picture(queued({}, MINE, 'glass'), card('Ελληνικά', 'γυαλί', 'glass (material, clear)'))).toBeUndefined();
    expect(picture(queued({}, MINE, 'glass (material, clear)'), card('Ελληνικά', 'γυαλί', 'glass (material, clear); lens'))).toBe(HOODIE);
    for (const not of ['a hoodie', '🧥', 'M3 12h18']) expect(picture(queued(), card('Español', 'sudadera', 'hoodie', not)), not).toBeUndefined();
    expect(picture(queued({}, MINE, ''), card('Español', 'sudadera', ''))).toBeUndefined();
  });

  it("isn't the fruit's for the color: an adjective only takes another adjective's", () => {
    const color = queued({ entry: 'pomarańczowy', fields: { Meaning: 'orange', PartOfSpeech: 'adjective', Icon: MINE } });
    const fruit = card('Español', 'naranja', 'orange');
    const adjective = card('Deutsch', 'orange', 'orange');
    expect(picture(color, fruit)).toBeUndefined();
    expect(picture(color, fruit, { ...adjective, fields: { ...adjective.fields, PartOfSpeech: 'adjective' } })).toBe(HOODIE);
  });

  it('goes by the same thing as the servers, which look before they draw', () => {
    type Case = { language: string; entry: string; meaning: string; part?: string; tags?: string[]; thing: string };
    const cases: Case[] = JSON.parse(readFileSync('server/speech/tests/same_thing.json', 'utf8'));
    for (const { language, entry, meaning, part = '', tags = [], thing } of cases) {
      expect(thingOf(language === 'english' ? 'en' : 'xx', entry, meaning, isAdjective({ fields: { PartOfSpeech: part }, tags })), `${entry}: ${meaning}`).toBe(thing);
    }
  });

  it('leaves a word with no picture as it is', () => {
    // The color, whose picture Claude left out, and not the fruit.
    expect(picture(queued({ entry: 'pomarańczowy' }, '', 'orange'), card('Español', 'naranja', 'orange'))).toBeUndefined();
  });

  it("stays on the queue when the server's next answer comes", () => {
    const store = createNoteQueueStore();
    const other = queued({ id: 2 });
    store.set({ pictures: new Map([[1, HOODIE]]) });
    for (let i = 0; i < 2; i++) {
      store.set({ queue: { available: true, items: [queued(), other] } });
      expect(store.get().queue!.items.map((n) => n.fields.Icon)).toEqual([HOODIE, MINE]);
      expect(store.get().queue!.items[1]).toBe(other);
    }
    store.clear();
    expect(store.get().pictures.size).toBe(0);
    const queue = { available: true, items: [other] };
    expect(withPictures(queue, new Map([[1, HOODIE]]))).toBe(queue);
  });
});
